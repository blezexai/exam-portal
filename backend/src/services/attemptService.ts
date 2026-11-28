import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Exam, IExam } from '../models/Exam';
import { Question, IQuestion } from '../models/Question';
import { User } from '../models/User';
import { ExamAttempt, IExamAttempt } from '../models/ExamAttempt';
import { StudentAnswer } from '../models/StudentAnswer';
import { Result } from '../models/Result';
import { AppError } from '../utils/AppError';
import { env } from '../config/env';
import { generateCode, generateOpaqueToken, sha256 } from '../utils/crypto';
import { isExamCurrentlyAvailable } from './examService';
import { getSystemSettings } from './settingsService';
import { computeExamEvaluation } from './evaluationService';
import { emailService } from './emailService';
import { AnswerPaletteStatus, OptionKey, SubmissionType } from '../types';

interface RegistrationTokenPayload {
  type: 'exam_reg';
  studentId: string;
  examId: string;
  fullName: string;
  email: string;
  phone: string;
  studentIdCode?: string;
  institution?: string;
  customFields?: Record<string, string>;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function computePaletteStatus(selectedAnswer: OptionKey | null, markedForReview: boolean, visited = true): AnswerPaletteStatus {
  if (selectedAnswer && markedForReview) return 'answered_and_marked';
  if (selectedAnswer) return 'answered';
  if (markedForReview) return 'marked_for_review';
  return visited ? 'visited_unanswered' : 'not_visited';
}

async function resolveExamByIdOrSlug(examIdOrSlug: string): Promise<IExam> {
  const query = mongoose.isValidObjectId(examIdOrSlug)
    ? { $or: [{ _id: examIdOrSlug }, { slug: examIdOrSlug }] }
    : { slug: examIdOrSlug };
  const exam = await Exam.findOne(query);
  if (!exam || !isExamCurrentlyAvailable(exam)) {
    throw new AppError('Examination is not currently available.', 404, 'EXAM_UNAVAILABLE');
  }
  return exam;
}

async function selectQuestionsForAttempt(exam: IExam): Promise<IQuestion[]> {
  if (exam.questionSelection.mode === 'manual') {
    const questions = await Question.find({
      _id: { $in: exam.questionSelection.manualQuestionIds },
      status: 'published',
    });
    if (questions.length < exam.totalQuestions) {
      throw new AppError(
        'This examination does not have enough published questions ready. Please contact an administrator.',
        400,
        'MISSING_QUESTIONS'
      );
    }
    const ordered = exam.settings.shuffleQuestions ? shuffleArray(questions) : questions;
    return ordered.slice(0, exam.totalQuestions);
  }

  const rules = exam.questionSelection.randomRules;
  const baseMatch: Record<string, unknown> = { status: 'published' };
  if (rules.categories && rules.categories.length > 0) {
    baseMatch.category = { $in: rules.categories };
  }

  const requestedSum = (rules.easyCount || 0) + (rules.mediumCount || 0) + (rules.hardCount || 0);
  let chosen: IQuestion[] = [];

  if (requestedSum === 0) {
    const docs = await Question.aggregate([
      { $match: baseMatch },
      { $sample: { size: exam.totalQuestions } },
    ]);
    if (docs.length < exam.totalQuestions) {
      throw new AppError('Insufficient published questions available for this exam.', 400, 'MISSING_QUESTIONS');
    }
    chosen = docs;
  } else {
    const [easyDocs, medDocs, hardDocs] = await Promise.all([
      rules.easyCount > 0
        ? Question.aggregate([{ $match: { ...baseMatch, difficulty: 'easy' } }, { $sample: { size: rules.easyCount } }])
        : Promise.resolve([]),
      rules.mediumCount > 0
        ? Question.aggregate([{ $match: { ...baseMatch, difficulty: 'medium' } }, { $sample: { size: rules.mediumCount } }])
        : Promise.resolve([]),
      rules.hardCount > 0
        ? Question.aggregate([{ $match: { ...baseMatch, difficulty: 'hard' } }, { $sample: { size: rules.hardCount } }])
        : Promise.resolve([]),
    ]);

    if (
      easyDocs.length < rules.easyCount ||
      medDocs.length < rules.mediumCount ||
      hardDocs.length < rules.hardCount
    ) {
      throw new AppError('Insufficient published questions matching difficulty distribution.', 400, 'MISSING_QUESTIONS');
    }
    chosen = [...easyDocs, ...medDocs, ...hardDocs];
  }

  return exam.settings.shuffleQuestions ? shuffleArray(chosen) : chosen;
}

export async function registerForExam(
  examIdOrSlug: string,
  payload: {
    fullName: string;
    email: string;
    phone: string;
    studentIdCode?: string;
    institution?: string;
    customFields?: Record<string, string>;
  },
  authenticatedUser?: { sub: string; email: string; role: string }
) {
  const exam = await resolveExamByIdOrSlug(examIdOrSlug);

  if (exam.registrationConfig?.requireLogin && !authenticatedUser) {
    throw new AppError('Student login is required before registering for this examination.', 401, 'LOGIN_REQUIRED');
  }
  if (exam.registrationConfig?.requireStudentId && !payload.studentIdCode?.trim()) {
    throw new AppError('Student ID is required for this examination.', 400, 'STUDENT_ID_REQUIRED');
  }
  if (exam.registrationConfig?.requireInstitution && !payload.institution?.trim()) {
    throw new AppError('College / Institution name is required for this examination.', 400, 'INSTITUTION_REQUIRED');
  }

  for (const field of exam.registrationConfig?.customFields || []) {
    if (field.required && !payload.customFields?.[field.name]?.trim()) {
      throw new AppError(`${field.label} is required.`, 400, 'CUSTOM_FIELD_REQUIRED');
    }
  }

  const normalizedEmail = authenticatedUser ? authenticatedUser.email : payload.email.toLowerCase().trim();
  let student = await User.findOne({ email: normalizedEmail });

  if (student && student.role === 'admin') {
    throw new AppError('Administrator accounts cannot register as exam candidates.', 403, 'ADMIN_CANNOT_ATTEMPT');
  }
  if (student && student.status !== 'active') {
    throw new AppError('Your student account is suspended or inactive.', 403, 'ACCOUNT_INACTIVE');
  }

  if (!student) {
    student = await User.create({
      name: payload.fullName,
      email: normalizedEmail,
      phone: payload.phone,
      studentIdCode: payload.studentIdCode || undefined,
      institution: payload.institution || undefined,
      extraFields: payload.customFields || {},
      role: 'student',
      status: 'active',
    });
  } else {
    student.name = payload.fullName;
    student.phone = payload.phone;
    if (payload.studentIdCode) student.studentIdCode = payload.studentIdCode;
    if (payload.institution) student.institution = payload.institution;
    if (payload.customFields) student.extraFields = { ...(student.extraFields || {}), ...payload.customFields };
    await student.save();
  }

  // Check active attempt or completed attempts against maxAttempts
  const existingAttempts = await ExamAttempt.find({
    examId: exam._id,
    studentId: student._id,
  }).sort({ attemptNumber: -1 });

  const inProgress = existingAttempts.find((a) => a.status === 'in_progress');
  if (inProgress && new Date() > inProgress.serverDeadline) {
    await finalizeAndEvaluateAttempt(String(inProgress._id), 'auto_timeout');
  } else if (inProgress) {
    // Allow recovery via registration token
    const regToken = jwt.sign(
      {
        type: 'exam_reg',
        studentId: String(student._id),
        examId: String(exam._id),
        fullName: payload.fullName,
        email: normalizedEmail,
        phone: payload.phone,
        studentIdCode: payload.studentIdCode,
        institution: payload.institution,
        customFields: payload.customFields,
      } satisfies RegistrationTokenPayload,
      env.attemptTokenSecret,
      { expiresIn: '6h' }
    );

    return {
      registrationToken: regToken,
      examId: String(exam._id),
      studentId: String(student._id),
      hasActiveAttempt: true,
      activeAttemptId: String(inProgress._id),
    };
  }

  const completedCount = await ExamAttempt.countDocuments({
    examId: exam._id,
    studentId: student._id,
    status: { $in: ['submitted', 'expired'] },
  });

  if (completedCount >= exam.maxAttempts) {
    throw new AppError(
      `Attempt limit reached. You have already used ${completedCount} of ${exam.maxAttempts} allowed attempt(s) for this examination.`,
      409,
      'ATTEMPT_LIMIT_REACHED'
    );
  }

  const regToken = jwt.sign(
    {
      type: 'exam_reg',
      studentId: String(student._id),
      examId: String(exam._id),
      fullName: payload.fullName,
      email: normalizedEmail,
      phone: payload.phone,
      studentIdCode: payload.studentIdCode,
      institution: payload.institution,
      customFields: payload.customFields,
    } satisfies RegistrationTokenPayload,
    env.attemptTokenSecret,
    { expiresIn: '6h' }
  );

  return {
    registrationToken: regToken,
    examId: String(exam._id),
    studentId: String(student._id),
    hasActiveAttempt: false,
  };
}

export async function startExamAttempt(
  examIdOrSlug: string,
  input: { registrationToken?: string; email?: string },
  authenticatedUser?: { sub: string; email: string; name: string },
  metadata?: { ipAddress?: string; userAgent?: string }
) {
  const exam = await resolveExamByIdOrSlug(examIdOrSlug);

  let studentId: string;
  let snapshot: IExamAttempt['registrationSnapshot'];

  if (input.registrationToken) {
    let decoded: RegistrationTokenPayload;
    try {
      decoded = jwt.verify(input.registrationToken, env.attemptTokenSecret) as RegistrationTokenPayload;
    } catch {
      throw new AppError('Your exam registration session expired. Please register again.', 401, 'INVALID_REG_TOKEN');
    }
    if (decoded.type !== 'exam_reg' || decoded.examId !== String(exam._id)) {
      throw new AppError('Registration token does not match this examination.', 403, 'INVALID_REG_TOKEN');
    }
    studentId = decoded.studentId;
    snapshot = {
      fullName: decoded.fullName,
      email: decoded.email,
      phone: decoded.phone,
      studentIdCode: decoded.studentIdCode,
      institution: decoded.institution,
      customFields: decoded.customFields,
    };
  } else if (authenticatedUser) {
    const user = await User.findById(authenticatedUser.sub);
    if (!user) throw new AppError('Student user not found.', 404, 'USER_NOT_FOUND');
    studentId = String(user._id);
    snapshot = {
      fullName: user.name,
      email: user.email,
      phone: user.phone,
      studentIdCode: user.studentIdCode,
      institution: user.institution,
    };
  } else {
    throw new AppError('Please complete exam registration before starting.', 400, 'REGISTRATION_REQUIRED');
  }

  // Check if there is an active in_progress attempt to resume
  const activeAttempt = await ExamAttempt.findOne({
    examId: exam._id,
    studentId,
    status: 'in_progress',
  });

  if (activeAttempt) {
    if (new Date() > activeAttempt.serverDeadline) {
      await finalizeAndEvaluateAttempt(String(activeAttempt._id), 'auto_timeout');
    } else {
      // Rotate/issue fresh attemptToken on recovery so browser session gets access cleanly
      const attemptToken = generateOpaqueToken(32);
      activeAttempt.attemptTokenHash = sha256(attemptToken);
      activeAttempt.lastActiveAt = new Date();
      await activeAttempt.save();

      return {
        attemptId: String(activeAttempt._id),
        attemptToken,
        resumed: true,
        serverDeadline: activeAttempt.serverDeadline,
      };
    }
  }

  const previousAttemptsCount = await ExamAttempt.countDocuments({
    examId: exam._id,
    studentId,
  });

  if (previousAttemptsCount >= exam.maxAttempts) {
    throw new AppError(
      `Attempt limit reached (${exam.maxAttempts} allowed).`,
      409,
      'ATTEMPT_LIMIT_REACHED'
    );
  }

  const selectedQuestions = await selectQuestionsForAttempt(exam);
  const optionKeys: OptionKey[] = ['A', 'B', 'C', 'D'];

  const assignedQuestions = selectedQuestions.map((q, idx) => ({
    questionId: q._id as mongoose.Types.ObjectId,
    order: idx,
    optionOrder: exam.settings.shuffleOptions ? shuffleArray(optionKeys) : optionKeys,
  }));

  const now = new Date();
  const durationDeadline = new Date(now.getTime() + exam.durationMinutes * 60 * 1000);
  const serverDeadline =
    exam.endDate && new Date(exam.endDate) < durationDeadline
      ? new Date(exam.endDate)
      : durationDeadline;

  const attemptToken = generateOpaqueToken(32);

  const attempt = await ExamAttempt.create({
    studentId,
    examId: exam._id,
    attemptNumber: previousAttemptsCount + 1,
    attemptTokenHash: sha256(attemptToken),
    assignedQuestions,
    startedAt: now,
    serverDeadline,
    status: 'in_progress',
    registrationSnapshot: snapshot,
    metadata: metadata || {},
    lastActiveAt: now,
  });

  // Pre-create initial StudentAnswer rows for all assigned questions
  await StudentAnswer.insertMany(
    assignedQuestions.map((aq) => ({
      attemptId: attempt._id,
      questionId: aq.questionId,
      selectedAnswer: null,
      status: 'not_visited',
      markedForReview: false,
      timeSpentSeconds: 0,
      savedAt: now,
    }))
  );

  return {
    attemptId: String(attempt._id),
    attemptToken,
    resumed: false,
    serverDeadline: attempt.serverDeadline,
  };
}

export async function getAttemptWorkspace(attemptId: string) {
  const attempt = await ExamAttempt.findById(attemptId).lean();
  if (!attempt) {
    throw new AppError('Exam attempt not found.', 404, 'ATTEMPT_NOT_FOUND');
  }

  const exam = await Exam.findById(attempt.examId).lean();
  if (!exam) {
    throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');
  }

  const now = new Date();
  if (attempt.status === 'in_progress' && now > new Date(attempt.serverDeadline)) {
    const finalized = await finalizeAndEvaluateAttempt(attemptId, 'auto_timeout');
    return {
      status: 'submitted',
      expired: true,
      resultId: finalized.resultId,
      resultCode: finalized.resultCode,
      resultAccessToken: finalized.resultAccessToken,
    };
  }

  if (attempt.status !== 'in_progress') {
    const existingResult = await Result.findOne({ attemptId: attempt._id }).lean();
    return {
      status: attempt.status,
      expired: attempt.status === 'expired',
      resultId: existingResult ? String(existingResult._id) : undefined,
      resultCode: existingResult?.resultCode,
    };
  }

  const questionIds = attempt.assignedQuestions.map((aq) => aq.questionId);
  const [questions, answers] = await Promise.all([
    Question.find({ _id: { $in: questionIds } })
      .select('questionCode questionText options marks negativeMarks category difficulty imageUrl')
      .lean(),
    StudentAnswer.find({ attemptId: attempt._id }).lean(),
  ]);

  const questionMap = new Map(questions.map((q) => [String(q._id), q]));
  const answerMap = new Map(answers.map((a) => [String(a.questionId), a]));

  // NEVER expose correctAnswer or explanation here!
  const sanitizedQuestions = attempt.assignedQuestions
    .sort((a, b) => a.order - b.order)
    .map((aq, index) => {
      const q = questionMap.get(String(aq.questionId));
      const ans = answerMap.get(String(aq.questionId));
      const optionByKey = new Map((q?.options || []).map((o) => [o.key, o.text]));
      const orderedOptions = (aq.optionOrder || ['A', 'B', 'C', 'D']).map((key) => ({
        key,
        text: optionByKey.get(key) || '',
      }));

      return {
        index,
        questionId: String(aq.questionId),
        questionCode: q?.questionCode || '',
        questionText: q?.questionText || '',
        imageUrl: q?.imageUrl || '',
        marks: q?.marks || 1,
        options: orderedOptions,
        selectedAnswer: ans?.selectedAnswer ?? null,
        markedForReview: ans?.markedForReview ?? false,
        paletteStatus: ans?.status || 'not_visited',
      };
    });

  const remainingSeconds = Math.max(
    0,
    Math.floor((new Date(attempt.serverDeadline).getTime() - now.getTime()) / 1000)
  );

  return {
    status: 'in_progress',
    expired: false,
    attemptId: String(attempt._id),
    studentName: attempt.registrationSnapshot.fullName,
    startedAt: attempt.startedAt,
    serverDeadline: attempt.serverDeadline,
    serverNow: now,
    remainingSeconds,
    exam: {
      id: String(exam._id),
      title: exam.title,
      durationMinutes: exam.durationMinutes,
      totalQuestions: exam.totalQuestions,
      totalMarks: exam.totalMarks,
      settings: {
        allowReview: exam.settings.allowReview,
        allowBackNavigation: exam.settings.allowBackNavigation,
        autoSubmitOnExpiry: exam.settings.autoSubmitOnExpiry,
        negativeMarkingEnabled: exam.settings.negativeMarkingEnabled,
        negativeMarksPerQuestion: exam.settings.negativeMarksPerQuestion,
      },
    },
    questions: sanitizedQuestions,
  };
}

export async function saveAttemptAnswer(
  attemptId: string,
  payload: {
    questionId: string;
    selectedAnswer?: OptionKey | null;
    markedForReview?: boolean;
    visited?: boolean;
    timeSpentDeltaSeconds?: number;
  }
) {
  const attempt = await ExamAttempt.findById(attemptId);
  if (!attempt) {
    throw new AppError('Exam attempt not found.', 404, 'ATTEMPT_NOT_FOUND');
  }

  if (attempt.status !== 'in_progress') {
    throw new AppError('This examination has already been submitted.', 409, 'ATTEMPT_LOCKED');
  }

  const now = new Date();
  // Server-controlled deadline check (small 2s tolerance for network latency, otherwise auto-submit)
  if (now.getTime() > new Date(attempt.serverDeadline).getTime() + 2000) {
    const finalized = await finalizeAndEvaluateAttempt(attemptId, 'auto_timeout');
    throw new AppError(
      `Examination time has expired and your attempt was automatically submitted (Result ID: ${finalized.resultCode}).`,
      409,
      'EXAM_EXPIRED'
    );
  }

  const isAssigned = attempt.assignedQuestions.some(
    (aq) => String(aq.questionId) === payload.questionId
  );
  if (!isAssigned) {
    throw new AppError('Question is not part of this examination attempt.', 400, 'INVALID_QUESTION');
  }

  const existing = await StudentAnswer.findOne({
    attemptId: attempt._id,
    questionId: payload.questionId,
  });

  const nextSelected =
    payload.selectedAnswer !== undefined ? payload.selectedAnswer : existing?.selectedAnswer ?? null;
  const nextMarked =
    payload.markedForReview !== undefined ? payload.markedForReview : existing?.markedForReview ?? false;
  const nextStatus = computePaletteStatus(nextSelected, nextMarked, payload.visited ?? true);

  const updated = await StudentAnswer.findOneAndUpdate(
    { attemptId: attempt._id, questionId: payload.questionId },
    {
      $set: {
        selectedAnswer: nextSelected,
        markedForReview: nextMarked,
        status: nextStatus,
        savedAt: now,
      },
      $inc: {
        timeSpentSeconds: payload.timeSpentDeltaSeconds || 0,
      },
    },
    { upsert: true, new: true }
  );

  attempt.lastActiveAt = now;
  await attempt.save();

  return {
    questionId: payload.questionId,
    selectedAnswer: updated.selectedAnswer,
    markedForReview: updated.markedForReview,
    paletteStatus: updated.status,
    savedAt: updated.savedAt,
  };
}

export async function finalizeAndEvaluateAttempt(
  attemptId: string,
  submissionType: SubmissionType = 'manual'
) {
  // Check if already submitted (fast idempotent path)
  const existingResult = await Result.findOne({ attemptId });
  if (existingResult) {
    return {
      alreadySubmitted: true,
      resultId: String(existingResult._id),
      resultCode: existingResult.resultCode,
    };
  }

  // Atomic state lock: only one caller can transition in_progress -> submitting
  const lockedAttempt = await ExamAttempt.findOneAndUpdate(
    { _id: attemptId, status: 'in_progress' },
    { $set: { status: 'submitting' } },
    { new: true }
  );

  if (!lockedAttempt) {
    // Either another concurrent request is finishing it or it's already submitted
    for (let i = 0; i < 10; i++) {
      const r = await Result.findOne({ attemptId });
      if (r) {
        return {
          alreadySubmitted: true,
          resultId: String(r._id),
          resultCode: r.resultCode,
        };
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new AppError('Attempt could not be submitted or does not exist.', 409, 'SUBMISSION_CONFLICT');
  }

  try {
    const [exam, settings, answers] = await Promise.all([
      Exam.findById(lockedAttempt.examId).lean(),
      getSystemSettings(),
      StudentAnswer.find({ attemptId: lockedAttempt._id }).lean(),
    ]);

    if (!exam) {
      throw new AppError('Associated examination not found.', 404, 'EXAM_NOT_FOUND');
    }

    const questionIds = lockedAttempt.assignedQuestions.map((aq) => aq.questionId);
    const questions = await Question.find({ _id: { $in: questionIds } }).lean();
    const questionMap = new Map(questions.map((q) => [String(q._id), q]));

    const orderedQuestions = lockedAttempt.assignedQuestions
      .sort((a, b) => a.order - b.order)
      .map((aq) => questionMap.get(String(aq.questionId)))
      .filter((q): q is NonNullable<typeof q> => Boolean(q));

    const effectiveGradingScale =
      exam.gradingScaleOverride && exam.gradingScaleOverride.length > 0
        ? exam.gradingScaleOverride
        : settings.gradingScale;

    const evaluation = computeExamEvaluation({
      questions: orderedQuestions.map((q) => ({
        questionId: String(q._id),
        questionCode: q.questionCode,
        questionText: q.questionText,
        correctAnswer: q.correctAnswer,
        marks: q.marks,
        negativeMarks: q.negativeMarks,
      })),
      answers: answers.map((a) => ({
        questionId: String(a.questionId),
        selectedAnswer: a.selectedAnswer,
        timeSpentSeconds: a.timeSpentSeconds,
      })),
      totalExamMarks: exam.totalMarks,
      passingMarks: exam.passingMarks,
      negativeMarkingEnabled: exam.settings.negativeMarkingEnabled,
      defaultNegativeMarksPerQuestion: exam.settings.negativeMarksPerQuestion,
      gradingScale: effectiveGradingScale,
    });

    const submittedAt = new Date();
    const rawElapsedSeconds = Math.floor(
      (submittedAt.getTime() - new Date(lockedAttempt.startedAt).getTime()) / 1000
    );
    const maxDurationSeconds = exam.durationMinutes * 60;
    const timeTakenSeconds = Math.min(maxDurationSeconds, Math.max(0, rawElapsedSeconds));

    const resultCode = generateCode('RES');
    const resultAccessToken = generateOpaqueToken(24);

    const result = await Result.create({
      resultCode,
      accessTokenHash: sha256(resultAccessToken),
      attemptId: lockedAttempt._id,
      studentId: lockedAttempt.studentId,
      examId: lockedAttempt.examId,
      totalQuestions: evaluation.totalQuestions,
      attemptedCount: evaluation.attemptedCount,
      correctCount: evaluation.correctCount,
      incorrectCount: evaluation.incorrectCount,
      unansweredCount: evaluation.unansweredCount,
      totalMarks: evaluation.totalMarks,
      marksObtained: evaluation.marksObtained,
      percentage: evaluation.percentage,
      grade: evaluation.grade,
      gradeColor: evaluation.gradeColor,
      gradeDescription: evaluation.gradeDescription,
      passed: evaluation.passed,
      timeTakenSeconds,
      questionBreakdown: evaluation.questionBreakdown,
      submittedAt,
    });

    lockedAttempt.status = 'submitted';
    lockedAttempt.submissionType = submissionType;
    lockedAttempt.submittedAt = submittedAt;
    await lockedAttempt.save();

    // Non-blocking optional email notification
    if (settings.resultFeatures.allowEmailResult && settings.emailConfig.enabled) {
      emailService
        .sendExamResultEmail({
          to: lockedAttempt.registrationSnapshot.email,
          studentName: lockedAttempt.registrationSnapshot.fullName,
          examTitle: exam.title,
          resultCode,
          marksObtained: evaluation.marksObtained,
          totalMarks: evaluation.totalMarks,
          percentage: evaluation.percentage,
          grade: evaluation.grade,
          passed: evaluation.passed,
        })
        .catch((err) => console.error('[EmailService] Failed sending result email:', err));
    }

    return {
      alreadySubmitted: false,
      resultId: String(result._id),
      resultCode: result.resultCode,
      resultAccessToken,
      resultVisibility: exam.settings.resultVisibility,
    };
  } catch (err) {
    // Release lock back to in_progress if unexpected DB error occurred before result creation
    const createdResult = await Result.findOne({ attemptId: lockedAttempt._id });
    if (!createdResult) {
      await ExamAttempt.updateOne({ _id: lockedAttempt._id, status: 'submitting' }, { $set: { status: 'in_progress' } });
    }
    throw err;
  }
}
