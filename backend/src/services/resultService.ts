import crypto from 'crypto';
import mongoose from 'mongoose';
import { Result } from '../models/Result';
import { Exam } from '../models/Exam';
import { ExamAttempt } from '../models/ExamAttempt';
import { User } from '../models/User';
import { AppError } from '../utils/AppError';
import { sha256 } from '../utils/crypto';
import { buildPaginationMeta, parsePagination } from '../utils/pagination';
import { getSystemSettings } from './settingsService';
import { resolveGradeForPercentage, round2 } from './gradingService';
import { recordAuditLog } from './auditService';

function safeHexMatch(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

export async function getResultForViewer(
  resultIdOrCode: string,
  options: {
    user?: { sub: string; role: string };
    accessToken?: string;
    attemptToken?: string;
  }
) {
  const query = mongoose.isValidObjectId(resultIdOrCode)
    ? { $or: [{ _id: resultIdOrCode }, { resultCode: resultIdOrCode }] }
    : { resultCode: resultIdOrCode };

  const result = await Result.findOne(query).lean();
  if (!result) {
    throw new AppError('Result not found.', 404, 'RESULT_NOT_FOUND');
  }

  // Authorization check
  let authorized = false;
  if (options.user?.role === 'admin') {
    authorized = true;
  } else if (options.user?.role === 'student' && String(result.studentId) === options.user.sub) {
    authorized = true;
  } else if (options.accessToken && safeHexMatch(sha256(options.accessToken), result.accessTokenHash)) {
    authorized = true;
  } else if (options.attemptToken) {
    const attempt = await ExamAttempt.findById(result.attemptId).select('attemptTokenHash').lean();
    if (attempt && safeHexMatch(sha256(options.attemptToken), attempt.attemptTokenHash)) {
      authorized = true;
    }
  }

  if (!authorized) {
    throw new AppError('You are not authorized to view this examination result.', 403, 'FORBIDDEN');
  }

  const [exam, student, attempt, settings] = await Promise.all([
    Exam.findById(result.examId).select('title slug category settings').lean(),
    User.findById(result.studentId).select('name email studentIdCode institution').lean(),
    ExamAttempt.findById(result.attemptId).select('startedAt submittedAt registrationSnapshot').lean(),
    getSystemSettings(),
  ]);

  const delayed = options.user?.role !== 'admin';
  const showScoreAndGrade = options.user?.role === 'admin' && exam?.settings?.showScoreAndGrade !== false;

  // NEVER expose questionBreakdown / answer keys to student result page
  return {
    id: String(result._id),
    resultCode: result.resultCode,
    examTitle: exam?.title || 'Examination',
    examCategory: exam?.category || '',
    studentName: attempt?.registrationSnapshot?.fullName || student?.name || 'Candidate',
    studentEmail: attempt?.registrationSnapshot?.email || student?.email || '',
    studentIdCode: attempt?.registrationSnapshot?.studentIdCode || student?.studentIdCode || '',
    examDate: attempt?.startedAt || result.submittedAt,
    submittedAt: result.submittedAt,
    timeTakenSeconds: result.timeTakenSeconds,
    resultVisibility: exam?.settings?.resultVisibility || 'immediate',
    showScoreAndGrade,
    features: settings.resultFeatures,
    summary: delayed
      ? null
      : {
          totalQuestions: result.totalQuestions,
          attemptedCount: result.attemptedCount,
          correctCount: result.correctCount,
          incorrectCount: result.incorrectCount,
          unansweredCount: result.unansweredCount,
          totalMarks: showScoreAndGrade ? result.totalMarks : null,
          marksObtained: showScoreAndGrade ? result.marksObtained : null,
          percentage: showScoreAndGrade ? result.percentage : null,
          grade: showScoreAndGrade ? result.grade : null,
          gradeColor: showScoreAndGrade ? result.gradeColor : null,
          gradeDescription: showScoreAndGrade ? result.gradeDescription : null,
          passed: result.passed,
        },
  };
}

async function findStudentsByIdentifier(identifier: string) {
  const trimmed = identifier.trim();
  if (!trimmed) return [];

  if (trimmed.includes('@')) {
    return User.find({ email: trimmed.toLowerCase(), role: 'student' })
      .select('_id name email phone')
      .lean();
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7) {
    throw new AppError('Please enter a valid email address or mobile number (at least 7 digits).', 400, 'INVALID_IDENTIFIER');
  }

  const candidates = await User.find({ role: 'student' })
    .select('_id name email phone')
    .lean();

  return candidates.filter((u) => {
    if (u.phone.trim() === trimmed) return true;
    const storedDigits = (u.phone || '').replace(/\D/g, '');
    return storedDigits.length >= 7 && storedDigits === digits;
  });
}

export async function lookupAttemptedExamsByIdentifier(identifier: string) {
  const students = await findStudentsByIdentifier(identifier);
  if (students.length === 0) {
    throw new AppError('No examination results found for this email or mobile number.', 404, 'RESULT_NOT_FOUND');
  }

  const studentIds = students.map((s) => s._id);
  const results = await Result.find({ studentId: { $in: studentIds } })
    .sort({ submittedAt: -1 })
    .populate('examId', 'title category')
    .populate('attemptId', 'attemptNumber')
    .select('resultCode examId attemptId submittedAt')
    .lean();

  if (results.length === 0) {
    throw new AppError('No completed examination results found for this email or mobile number.', 404, 'RESULT_NOT_FOUND');
  }

  return {
    studentName: students[0].name,
    exams: results.map((r) => {
      const exam = r.examId as unknown as { _id: mongoose.Types.ObjectId; title?: string; category?: string } | null;
      const attempt = r.attemptId as unknown as { attemptNumber?: number } | null;
      return {
        resultId: String(r._id),
        resultCode: r.resultCode,
        examId: exam ? String(exam._id) : '',
        examTitle: exam?.title || 'Examination',
        examCategory: exam?.category || '',
        attemptNumber: attempt?.attemptNumber || 1,
        submittedAt: r.submittedAt,
      };
    }),
  };
}

export async function lookupResultByIdentifier(input: {
  identifier?: string;
  resultId?: string;
  resultCode?: string;
  email?: string;
}) {
  const identity = (input.identifier || input.email || '').trim();
  if (!identity) {
    throw new AppError('Email address or mobile number is required.', 400, 'BAD_REQUEST');
  }

  const students = await findStudentsByIdentifier(identity);
  if (students.length === 0) {
    throw new AppError('No result found matching your details.', 404, 'RESULT_NOT_FOUND');
  }

  const studentIdSet = new Set(students.map((s) => String(s._id)));

  let result = null;
  if (input.resultId && mongoose.isValidObjectId(input.resultId)) {
    result = await Result.findById(input.resultId).select('_id studentId').lean();
  } else if (input.resultCode) {
    result = await Result.findOne({ resultCode: input.resultCode.trim().toUpperCase() })
      .select('_id studentId')
      .lean();
  }

  if (!result || !studentIdSet.has(String(result.studentId))) {
    throw new AppError('No matching examination result found for your details.', 404, 'RESULT_NOT_FOUND');
  }

  return getResultForViewer(String(result._id), {
    user: { sub: String(result.studentId), role: 'student' },
  });
}

export async function listStudentOwnResults(studentId: string, query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query, 20, 50);

  const [results, total] = await Promise.all([
    Result.find({ studentId })
      .sort({ submittedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('examId', 'title slug category settings')
      .select('-questionBreakdown -accessTokenHash')
      .lean(),
    Result.countDocuments({ studentId }),
  ]);

  const items = results.map((r) => {
    const exam = r.examId as unknown as {
      _id: mongoose.Types.ObjectId;
      title: string;
      category: string;
      settings?: { resultVisibility?: string; showScoreAndGrade?: boolean };
    };
    const delayed =
      exam?.settings?.resultVisibility === 'delayed' || exam?.settings?.showScoreAndGrade === false;
    return {
      id: String(r._id),
      resultCode: r.resultCode,
      examTitle: exam?.title || 'Examination',
      examCategory: exam?.category || '',
      submittedAt: r.submittedAt,
      timeTakenSeconds: r.timeTakenSeconds,
      delayed,
      marksObtained: delayed ? null : r.marksObtained,
      totalMarks: delayed ? null : r.totalMarks,
      percentage: delayed ? null : r.percentage,
      grade: delayed ? null : r.grade,
      gradeColor: delayed ? null : r.gradeColor,
      passed: delayed ? null : r.passed,
    };
  });

  return {
    items,
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function listAdminResults(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query, 20, 100);
  const filter: Record<string, unknown> = {};

  if (query.examId && query.examId !== 'all' && mongoose.isValidObjectId(String(query.examId))) {
    filter.examId = new mongoose.Types.ObjectId(String(query.examId));
  }
  if (query.grade && query.grade !== 'all') {
    filter.grade = String(query.grade);
  }
  if (query.passed === 'true' || query.passed === 'passed') {
    filter.passed = true;
  } else if (query.passed === 'false' || query.passed === 'failed') {
    filter.passed = false;
  }

  if (query.minPercentage !== undefined && query.minPercentage !== '') {
    filter.percentage = { ...(filter.percentage as object), $gte: Number(query.minPercentage) };
  }
  if (query.maxPercentage !== undefined && query.maxPercentage !== '') {
    filter.percentage = { ...(filter.percentage as object), $lte: Number(query.maxPercentage) };
  }

  if (query.startDate || query.endDate) {
    const dateRange: Record<string, Date> = {};
    if (query.startDate) dateRange.$gte = new Date(String(query.startDate));
    if (query.endDate) dateRange.$lte = new Date(String(query.endDate));
    filter.submittedAt = dateRange;
  }

  if (typeof query.search === 'string' && query.search.trim()) {
    const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matchingStudents = await User.find({
      role: 'student',
      $or: [
        { name: { $regex: escaped, $options: 'i' } },
        { email: { $regex: escaped, $options: 'i' } },
      ],
    })
      .select('_id')
      .lean();
    const studentIds = matchingStudents.map((s) => s._id);
    filter.$or = [
      { resultCode: { $regex: escaped, $options: 'i' } },
      { studentId: { $in: studentIds } },
    ];
  }

  const allowedSort: Record<string, string> = {
    submittedAt: 'submittedAt',
    marksObtained: 'marksObtained',
    percentage: 'percentage',
    timeTakenSeconds: 'timeTakenSeconds',
  };
  const sortField = allowedSort[String(query.sortBy || 'submittedAt')] || 'submittedAt';
  const sortDir = query.sortOrder === 'asc' ? 1 : -1;

  const [results, total] = await Promise.all([
    Result.find(filter)
      .sort({ [sortField]: sortDir })
      .skip(skip)
      .limit(limit)
      .populate('studentId', 'name email phone studentIdCode')
      .populate('examId', 'title category')
      .select('-questionBreakdown -accessTokenHash')
      .lean(),
    Result.countDocuments(filter),
  ]);

  const items = results.map((r) => {
    const student = r.studentId as unknown as {
      _id: mongoose.Types.ObjectId;
      name: string;
      email: string;
      phone?: string;
      studentIdCode?: string;
    };
    const exam = r.examId as unknown as { _id: mongoose.Types.ObjectId; title: string; category?: string };
    return {
      id: String(r._id),
      resultCode: r.resultCode,
      attemptId: String(r.attemptId),
      studentId: student ? String(student._id) : String(r.studentId),
      studentName: student?.name || 'Unknown',
      studentEmail: student?.email || '',
      examId: exam ? String(exam._id) : String(r.examId),
      examName: exam?.title || 'Examination',
      marksObtained: r.marksObtained,
      totalMarks: r.totalMarks,
      percentage: r.percentage,
      grade: r.grade,
      gradeColor: r.gradeColor,
      passed: r.passed,
      timeTakenSeconds: r.timeTakenSeconds,
      submittedAt: r.submittedAt,
      isAdjusted: Boolean(r.manualAdjustment?.isAdjusted),
    };
  });

  return {
    items,
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function getAdminResultDetail(resultId: string) {
  const result = await Result.findById(resultId)
    .populate('studentId', 'name email phone studentIdCode institution')
    .populate('examId', 'title slug category passingMarks totalMarks durationMinutes')
    .populate('attemptId', 'startedAt submittedAt submissionType attemptNumber registrationSnapshot')
    .select('-accessTokenHash')
    .lean();

  if (!result) {
    throw new AppError('Result not found.', 404, 'RESULT_NOT_FOUND');
  }

  return result;
}

export async function adjustResultScore(
  resultId: string,
  newMarks: number,
  reason: string,
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const result = await Result.findById(resultId);
  if (!result) {
    throw new AppError('Result not found.', 404, 'RESULT_NOT_FOUND');
  }

  if (newMarks < 0 || newMarks > result.totalMarks) {
    throw new AppError(`Adjusted marks must be between 0 and ${result.totalMarks}.`, 400, 'INVALID_MARKS');
  }

  const [exam, settings] = await Promise.all([
    Exam.findById(result.examId).lean(),
    getSystemSettings(),
  ]);

  const effectiveScale =
    exam?.gradingScaleOverride && exam.gradingScaleOverride.length > 0
      ? exam.gradingScaleOverride
      : settings.gradingScale;

  const prevSnapshot = {
    marksObtained: result.marksObtained,
    percentage: result.percentage,
    grade: result.grade,
    passed: result.passed,
  };

  const roundedNewMarks = round2(newMarks);
  const newPercentage = round2(
    result.totalMarks > 0 ? Math.min(100, Math.max(0, (roundedNewMarks / result.totalMarks) * 100)) : 0
  );
  const gradeTier = resolveGradeForPercentage(newPercentage, effectiveScale);
  const passingMarks = exam?.passingMarks ?? 0;
  const newPassed = roundedNewMarks >= passingMarks;

  result.manualAdjustment = {
    isAdjusted: true,
    previousMarks: result.marksObtained,
    newMarks: roundedNewMarks,
    reason,
    adjustedBy: new mongoose.Types.ObjectId(admin.id),
    adjustedAt: new Date(),
  };
  result.marksObtained = roundedNewMarks;
  result.percentage = newPercentage;
  result.grade = gradeTier.name;
  result.gradeColor = gradeTier.color;
  result.gradeDescription = gradeTier.description;
  result.passed = newPassed;

  await result.save();

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'RESULT_MANUALLY_ADJUSTED',
    entityType: 'result',
    entityId: String(result._id),
    description: `Adjusted score for ${result.resultCode} from ${prevSnapshot.marksObtained} to ${roundedNewMarks}. Reason: ${reason}`,
    previousValues: prevSnapshot,
    newValues: {
      marksObtained: result.marksObtained,
      percentage: result.percentage,
      grade: result.grade,
      passed: result.passed,
      reason,
    },
    ipAddress,
  });

  return result;
}
