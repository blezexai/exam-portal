import mongoose from 'mongoose';
import { Exam, IExam } from '../models/Exam';
import { Question } from '../models/Question';
import { ExamAttempt } from '../models/ExamAttempt';
import { Result } from '../models/Result';
import { AppError } from '../utils/AppError';
import { buildPaginationMeta, parsePagination } from '../utils/pagination';
import { recordAuditLog } from './auditService';
import { getSystemSettings } from './settingsService';
import { ExamStatus } from '../types';

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${base || 'exam'}-${Math.random().toString(36).slice(2, 6)}`;
}

export function isExamCurrentlyAvailable(exam: Pick<IExam, 'status' | 'startDate' | 'endDate'>, now = new Date()): boolean {
  if (!['published', 'active'].includes(exam.status)) {
    return false;
  }
  if (exam.startDate && now < new Date(exam.startDate)) {
    return false;
  }
  if (exam.endDate && now > new Date(exam.endDate)) {
    return false;
  }
  return true;
}

export async function validateExamQuestionPool(exam: IExam): Promise<{ valid: boolean; availableCount: number }> {
  if (exam.questionSelection.mode === 'manual') {
    const ids = exam.questionSelection.manualQuestionIds || [];
    if (ids.length < exam.totalQuestions) {
      throw new AppError(
        `Exam requires ${exam.totalQuestions} questions, but only ${ids.length} manual questions are assigned.`,
        400,
        'INSUFFICIENT_QUESTIONS'
      );
    }

    const publishedCount = await Question.countDocuments({
      _id: { $in: ids },
      status: 'published',
    });

    if (publishedCount < exam.totalQuestions) {
      throw new AppError(
        `Only ${publishedCount} of the selected questions are currently published. Publish at least ${exam.totalQuestions} questions before publishing this exam.`,
        400,
        'UNPUBLISHED_QUESTIONS'
      );
    }

    return { valid: true, availableCount: publishedCount };
  }

  // Random selection validation
  const rules = exam.questionSelection.randomRules;
  const requestedSum = (rules.easyCount || 0) + (rules.mediumCount || 0) + (rules.hardCount || 0);
  if (requestedSum > 0 && requestedSum !== exam.totalQuestions) {
    throw new AppError(
      `Difficulty counts (${requestedSum}) must equal totalQuestions (${exam.totalQuestions}).`,
      400,
      'INVALID_RANDOM_RULES'
    );
  }

  const baseFilter: Record<string, unknown> = { status: 'published' };
  if (rules.categories && rules.categories.length > 0) {
    baseFilter.category = { $in: rules.categories };
  }

  if (requestedSum === 0) {
    const totalAvailable = await Question.countDocuments(baseFilter);
    if (totalAvailable < exam.totalQuestions) {
      throw new AppError(
        `Insufficient published questions (${totalAvailable} available, ${exam.totalQuestions} required).`,
        400,
        'INSUFFICIENT_QUESTIONS'
      );
    }
    return { valid: true, availableCount: totalAvailable };
  }

  const [easyAvail, medAvail, hardAvail] = await Promise.all([
    Question.countDocuments({ ...baseFilter, difficulty: 'easy' }),
    Question.countDocuments({ ...baseFilter, difficulty: 'medium' }),
    Question.countDocuments({ ...baseFilter, difficulty: 'hard' }),
  ]);

  if (easyAvail < rules.easyCount || medAvail < rules.mediumCount || hardAvail < rules.hardCount) {
    throw new AppError(
      `Insufficient published questions for random rules. Available: Easy ${easyAvail} (need ${rules.easyCount}), Medium ${medAvail} (need ${rules.mediumCount}), Hard ${hardAvail} (need ${rules.hardCount}).`,
      400,
      'INSUFFICIENT_QUESTIONS'
    );
  }

  return { valid: true, availableCount: easyAvail + medAvail + hardAvail };
}

export async function listPublicExams() {
  const now = new Date();
  const exams = await Exam.find({
    status: { $in: ['published', 'active'] },
    $and: [
      { $or: [{ startDate: null }, { startDate: { $exists: false } }, { startDate: { $lte: now } }] },
      { $or: [{ endDate: null }, { endDate: { $exists: false } }, { endDate: { $gte: now } }] },
    ],
  })
    .select(
      'title slug description instructions eligibility category durationMinutes totalQuestions totalMarks passingMarks startDate endDate maxAttempts registrationConfig settings status'
    )
    .sort({ createdAt: -1 })
    .lean();

  return exams;
}

export async function getPublicExamById(examIdOrSlug: string) {
  const query = mongoose.isValidObjectId(examIdOrSlug)
    ? { $or: [{ _id: examIdOrSlug }, { slug: examIdOrSlug }] }
    : { slug: examIdOrSlug };

  const exam = await Exam.findOne(query)
    .select(
      'title slug description instructions eligibility category durationMinutes totalQuestions totalMarks passingMarks startDate endDate maxAttempts registrationConfig settings status'
    )
    .lean();

  if (!exam || !isExamCurrentlyAvailable(exam)) {
    throw new AppError('This examination is currently unavailable or closed.', 404, 'EXAM_UNAVAILABLE');
  }

  return exam;
}

export async function listAdminExams(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query, 20, 100);
  const filter: Record<string, unknown> = {};

  if (query.status && query.status !== 'all') {
    filter.status = query.status;
  }
  if (query.category && query.category !== 'all') {
    filter.category = query.category;
  }
  if (typeof query.search === 'string' && query.search.trim()) {
    const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { title: { $regex: escaped, $options: 'i' } },
      { slug: { $regex: escaped, $options: 'i' } },
      { category: { $regex: escaped, $options: 'i' } },
    ];
  }

  const [exams, total] = await Promise.all([
    Exam.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Exam.countDocuments(filter),
  ]);

  // Attach attempt & result counts
  const examIds = exams.map((e) => e._id);
  const [attemptCounts, resultCounts] = await Promise.all([
    ExamAttempt.aggregate([
      { $match: { examId: { $in: examIds } } },
      { $group: { _id: '$examId', count: { $sum: 1 } } },
    ]),
    Result.aggregate([
      { $match: { examId: { $in: examIds } } },
      { $group: { _id: '$examId', count: { $sum: 1 }, avgPct: { $avg: '$percentage' } } },
    ]),
  ]);

  const attemptMap = new Map(attemptCounts.map((a) => [String(a._id), a.count]));
  const resultMap = new Map(
    resultCounts.map((r) => [String(r._id), { count: r.count, avgPct: Math.round((r.avgPct || 0) * 100) / 100 }])
  );

  const items = exams.map((exam) => ({
    ...exam,
    attemptCount: attemptMap.get(String(exam._id)) || 0,
    completedCount: resultMap.get(String(exam._id))?.count || 0,
    averagePercentage: resultMap.get(String(exam._id))?.avgPct || 0,
  }));

  return {
    items,
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function getAdminExamById(examId: string) {
  const exam = await Exam.findById(examId)
    .populate('questionSelection.manualQuestionIds', 'questionCode questionText category difficulty marks status')
    .lean();
  if (!exam) {
    throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');
  }
  return exam;
}

export async function createExam(
  input: Record<string, unknown>,
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const settingsDoc = await getSystemSettings();
  const defaults = settingsDoc.examDefaults;

  const title = String(input.title || '');
  const slug = input.slug ? String(input.slug) : slugifyTitle(title);

  if (Number(input.passingMarks) > Number(input.totalMarks)) {
    throw new AppError('Passing marks cannot exceed total marks.', 400, 'INVALID_MARKS');
  }

  const startDate = input.startDate ? new Date(String(input.startDate)) : undefined;
  const endDate = input.endDate ? new Date(String(input.endDate)) : undefined;
  if (startDate && endDate && endDate <= startDate) {
    throw new AppError('End date/time must be after start date/time.', 400, 'INVALID_DATES');
  }

  const exam = new Exam({
    ...input,
    slug,
    startDate,
    endDate,
    settings: {
      negativeMarkingEnabled: defaults.negativeMarkingEnabled,
      negativeMarksPerQuestion: defaults.negativeMarksPerQuestion,
      shuffleQuestions: defaults.shuffleQuestions,
      shuffleOptions: defaults.shuffleOptions,
      allowReview: defaults.allowReview,
      allowBackNavigation: defaults.allowBackNavigation,
      autoSubmitOnExpiry: defaults.autoSubmitOnExpiry,
      resultVisibility: defaults.resultVisibility,
      allowAnswerReview: defaults.allowAnswerReview,
      showScoreAndGrade: defaults.showScoreAndGrade,
      ...((input.settings as Record<string, unknown>) || {}),
    },
    status: (input.status as ExamStatus) || 'draft',
    createdBy: admin.id,
    updatedBy: admin.id,
  });

  if (['published', 'active'].includes(exam.status)) {
    await validateExamQuestionPool(exam);
  }

  await exam.save();

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'EXAM_CREATED',
    entityType: 'exam',
    entityId: String(exam._id),
    description: `Created examination "${exam.title}"`,
    newValues: { title: exam.title, slug: exam.slug, status: exam.status },
    ipAddress,
  });

  return exam;
}

export async function updateExam(
  examId: string,
  updates: Record<string, unknown>,
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const exam = await Exam.findById(examId);
  if (!exam) {
    throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');
  }

  const prev = { title: exam.title, status: exam.status, durationMinutes: exam.durationMinutes };

  if (updates.title !== undefined) exam.title = String(updates.title);
  if (updates.slug !== undefined) exam.slug = String(updates.slug);
  if (updates.description !== undefined) exam.description = String(updates.description);
  if (updates.instructions !== undefined) exam.instructions = String(updates.instructions);
  if (updates.eligibility !== undefined) exam.eligibility = String(updates.eligibility);
  if (updates.category !== undefined) exam.category = String(updates.category);
  if (updates.durationMinutes !== undefined) exam.durationMinutes = Number(updates.durationMinutes);
  if (updates.totalQuestions !== undefined) exam.totalQuestions = Number(updates.totalQuestions);
  if (updates.totalMarks !== undefined) exam.totalMarks = Number(updates.totalMarks);
  if (updates.passingMarks !== undefined) exam.passingMarks = Number(updates.passingMarks);
  if (updates.maxAttempts !== undefined) exam.maxAttempts = Number(updates.maxAttempts);
  if (updates.startDate !== undefined) {
    exam.startDate = updates.startDate ? new Date(String(updates.startDate)) : undefined;
  }
  if (updates.endDate !== undefined) {
    exam.endDate = updates.endDate ? new Date(String(updates.endDate)) : undefined;
  }
  if (updates.registrationConfig) {
    exam.registrationConfig = {
      ...exam.registrationConfig,
      ...(updates.registrationConfig as IExam['registrationConfig']),
    };
  }
  if (updates.settings) {
    exam.settings = {
      ...exam.settings,
      ...(updates.settings as IExam['settings']),
    };
  }
  if (updates.questionSelection) {
    exam.questionSelection = {
      ...exam.questionSelection,
      ...(updates.questionSelection as IExam['questionSelection']),
    };
  }
  if (updates.status !== undefined) {
    exam.status = updates.status as ExamStatus;
  }

  if (exam.passingMarks > exam.totalMarks) {
    throw new AppError('Passing marks cannot exceed total marks.', 400, 'INVALID_MARKS');
  }
  if (exam.startDate && exam.endDate && exam.endDate <= exam.startDate) {
    throw new AppError('End date/time must be after start date/time.', 400, 'INVALID_DATES');
  }

  if (['published', 'active'].includes(exam.status)) {
    await validateExamQuestionPool(exam);
  }

  exam.updatedBy = new mongoose.Types.ObjectId(admin.id);
  await exam.save();

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'EXAM_UPDATED',
    entityType: 'exam',
    entityId: String(exam._id),
    description: `Updated examination "${exam.title}"`,
    previousValues: prev,
    newValues: { title: exam.title, status: exam.status, durationMinutes: exam.durationMinutes },
    ipAddress,
  });

  return exam;
}

export async function publishExam(examId: string, admin: { id: string; email: string }, ipAddress?: string) {
  const exam = await Exam.findById(examId);
  if (!exam) throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');

  await validateExamQuestionPool(exam);

  const prevStatus = exam.status;
  exam.status = 'published';
  exam.updatedBy = new mongoose.Types.ObjectId(admin.id);
  await exam.save();

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'EXAM_PUBLISHED',
    entityType: 'exam',
    entityId: String(exam._id),
    description: `Published examination "${exam.title}"`,
    previousValues: { status: prevStatus },
    newValues: { status: 'published' },
    ipAddress,
  });

  return exam;
}

export async function closeExam(examId: string, admin: { id: string; email: string }, ipAddress?: string) {
  const exam = await Exam.findById(examId);
  if (!exam) throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');

  const prevStatus = exam.status;
  exam.status = 'closed';
  exam.updatedBy = new mongoose.Types.ObjectId(admin.id);
  await exam.save();

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'EXAM_CLOSED',
    entityType: 'exam',
    entityId: String(exam._id),
    description: `Closed examination "${exam.title}"`,
    previousValues: { status: prevStatus },
    newValues: { status: 'closed' },
    ipAddress,
  });

  return exam;
}

export async function scheduleExam(
  examId: string,
  startDateStr: string,
  endDateStr: string | null | undefined,
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const exam = await Exam.findById(examId);
  if (!exam) throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');

  await validateExamQuestionPool(exam);

  const startDate = new Date(startDateStr);
  const endDate = endDateStr ? new Date(endDateStr) : undefined;
  if (endDate && endDate <= startDate) {
    throw new AppError('End date must be after start date.', 400, 'INVALID_DATES');
  }

  exam.startDate = startDate;
  exam.endDate = endDate;
  exam.status = startDate <= new Date() ? 'published' : 'scheduled';
  exam.updatedBy = new mongoose.Types.ObjectId(admin.id);
  await exam.save();

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'EXAM_SCHEDULED',
    entityType: 'exam',
    entityId: String(exam._id),
    description: `Scheduled examination "${exam.title}"`,
    newValues: { startDate, endDate, status: exam.status },
    ipAddress,
  });

  return exam;
}

export async function duplicateExam(examId: string, admin: { id: string; email: string }, ipAddress?: string) {
  const source = await Exam.findById(examId).lean();
  if (!source) throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');

  const copyTitle = `${source.title} (Copy)`;
  const copy = await Exam.create({
    ...source,
    _id: undefined,
    title: copyTitle,
    slug: slugifyTitle(copyTitle),
    status: 'draft',
    createdBy: admin.id,
    updatedBy: admin.id,
    createdAt: undefined,
    updatedAt: undefined,
  });

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'EXAM_DUPLICATED',
    entityType: 'exam',
    entityId: String(copy._id),
    description: `Duplicated examination "${source.title}" into "${copy.title}"`,
    ipAddress,
  });

  return copy;
}

export async function deleteExam(examId: string, admin: { id: string; email: string }, ipAddress?: string) {
  const exam = await Exam.findById(examId);
  if (!exam) throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');

  const hasAttempts = await ExamAttempt.exists({ examId: exam._id });
  if (hasAttempts) {
    throw new AppError(
      'Cannot delete an examination that already has student attempts. Close or archive it instead.',
      409,
      'EXAM_HAS_ATTEMPTS'
    );
  }

  await exam.deleteOne();

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'EXAM_DELETED',
    entityType: 'exam',
    entityId: examId,
    description: `Deleted examination "${exam.title}"`,
    ipAddress,
  });
}

export async function getExamPreviewForAdmin(examId: string) {
  const exam = await Exam.findById(examId).lean();
  if (!exam) throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');

  let sampleQuestions = [];
  if (exam.questionSelection.mode === 'manual') {
    sampleQuestions = await Question.find({
      _id: { $in: exam.questionSelection.manualQuestionIds },
      status: 'published',
    })
      .select('questionCode questionText options marks difficulty category imageUrl')
      .lean();
  } else {
    const filter: Record<string, unknown> = { status: 'published' };
    if (exam.questionSelection.randomRules?.categories?.length) {
      filter.category = { $in: exam.questionSelection.randomRules.categories };
    }
    sampleQuestions = await Question.find(filter)
      .limit(exam.totalQuestions)
      .select('questionCode questionText options marks difficulty category imageUrl')
      .lean();
  }

  return {
    exam,
    sampleQuestions,
  };
}
