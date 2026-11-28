import mongoose from 'mongoose';
import { User } from '../models/User';
import { Exam } from '../models/Exam';
import { ExamAttempt } from '../models/ExamAttempt';
import { Result } from '../models/Result';
import { Question } from '../models/Question';
import { AuditLog } from '../models/AuditLog';
import { AppError } from '../utils/AppError';
import { round2 } from './gradingService';

export async function getDashboardAnalytics(filters: {
  examId?: string;
  startDate?: string;
  endDate?: string;
}) {
  const resultMatch: Record<string, unknown> = {};
  const attemptMatch: Record<string, unknown> = {};

  if (filters.examId && filters.examId !== 'all' && mongoose.isValidObjectId(filters.examId)) {
    const oid = new mongoose.Types.ObjectId(filters.examId);
    resultMatch.examId = oid;
    attemptMatch.examId = oid;
  }

  if (filters.startDate || filters.endDate) {
    const range: Record<string, Date> = {};
    if (filters.startDate) range.$gte = new Date(filters.startDate);
    if (filters.endDate) range.$lte = new Date(filters.endDate);
    resultMatch.submittedAt = range;
    attemptMatch.startedAt = range;
  }

  const [
    totalStudents,
    totalExams,
    publishedExams,
    totalAttempts,
    completedAttempts,
    activeAttempts,
    scoreSummary,
    participationOverTime,
    gradeDistribution,
    scoreDistributionRaw,
    examComparison,
    questionPerfRaw,
    recentAttempts,
    recentActivity,
    upcomingExams,
  ] = await Promise.all([
    User.countDocuments({ role: 'student' }),
    Exam.countDocuments(),
    Exam.countDocuments({ status: { $in: ['published', 'active'] } }),
    ExamAttempt.countDocuments(attemptMatch),
    ExamAttempt.countDocuments({ ...attemptMatch, status: 'submitted' }),
    ExamAttempt.countDocuments({ ...attemptMatch, status: 'in_progress' }),
    Result.aggregate([
      { $match: resultMatch },
      {
        $group: {
          _id: null,
          avgPercentage: { $avg: '$percentage' },
          avgMarks: { $avg: '$marksObtained' },
          passCount: { $sum: { $cond: ['$passed', 1, 0] } },
          failCount: { $sum: { $cond: ['$passed', 0, 1] } },
          total: { $sum: 1 },
        },
      },
    ]),
    Result.aggregate([
      { $match: resultMatch },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$submittedAt' } },
          count: { $sum: 1 },
          avgPercentage: { $avg: '$percentage' },
        },
      },
      { $sort: { _id: 1 } },
      { $limit: 30 },
    ]),
    Result.aggregate([
      { $match: resultMatch },
      {
        $group: {
          _id: '$grade',
          count: { $sum: 1 },
          color: { $first: '$gradeColor' },
        },
      },
      { $sort: { count: -1 } },
    ]),
    Result.aggregate([
      { $match: resultMatch },
      {
        $bucket: {
          groupBy: '$percentage',
          boundaries: [0, 20, 40, 60, 80, 101],
          default: 'Other',
          output: { count: { $sum: 1 } },
        },
      },
    ]),
    Result.aggregate([
      { $match: resultMatch },
      {
        $group: {
          _id: '$examId',
          attempts: { $sum: 1 },
          avgPercentage: { $avg: '$percentage' },
          passCount: { $sum: { $cond: ['$passed', 1, 0] } },
        },
      },
      {
        $lookup: {
          from: 'exams',
          localField: '_id',
          foreignField: '_id',
          as: 'exam',
        },
      },
      { $unwind: '$exam' },
      {
        $project: {
          examId: '$_id',
          examTitle: '$exam.title',
          attempts: 1,
          avgPercentage: { $round: ['$avgPercentage', 2] },
          passRate: {
            $round: [{ $multiply: [{ $divide: ['$passCount', '$attempts'] }, 100] }, 2],
          },
        },
      },
      { $sort: { attempts: -1 } },
      { $limit: 8 },
    ]),
    Result.aggregate([
      { $match: resultMatch },
      { $unwind: '$questionBreakdown' },
      {
        $group: {
          _id: '$questionBreakdown.questionId',
          questionCode: { $first: '$questionBreakdown.questionCode' },
          questionText: { $first: '$questionBreakdown.questionText' },
          delivered: { $sum: 1 },
          correct: { $sum: { $cond: ['$questionBreakdown.isCorrect', 1, 0] } },
          skipped: { $sum: { $cond: ['$questionBreakdown.isSkipped', 1, 0] } },
          avgTimeSeconds: { $avg: '$questionBreakdown.timeSpentSeconds' },
        },
      },
      {
        $addFields: {
          incorrect: { $subtract: ['$delivered', { $add: ['$correct', '$skipped'] }] },
          accuracy: {
            $round: [{ $multiply: [{ $divide: ['$correct', '$delivered'] }, 100] }, 2],
          },
        },
      },
      { $sort: { accuracy: 1 } },
    ]),
    ExamAttempt.find(attemptMatch)
      .sort({ startedAt: -1 })
      .limit(6)
      .populate('studentId', 'name email')
      .populate('examId', 'title')
      .select('status startedAt submittedAt registrationSnapshot')
      .lean(),
    AuditLog.find().sort({ timestamp: -1 }).limit(8).lean(),
    Exam.find({ status: { $in: ['scheduled', 'published', 'active'] } })
      .sort({ startDate: 1, createdAt: -1 })
      .limit(5)
      .select('title status startDate endDate durationMinutes totalQuestions')
      .lean(),
  ]);

  const summary = scoreSummary[0] || {
    avgPercentage: 0,
    avgMarks: 0,
    passCount: 0,
    failCount: 0,
    total: 0,
  };

  const passPercentage = summary.total > 0 ? round2((summary.passCount / summary.total) * 100) : 0;

  const bucketLabels: Record<string, string> = {
    '0': '0-19%',
    '20': '20-39%',
    '40': '40-59%',
    '60': '60-79%',
    '80': '80-100%',
  };
  const bucketMap = new Map(scoreDistributionRaw.map((b) => [String(b._id), b.count]));
  const scoreDistribution = ['0', '20', '40', '60', '80'].map((key) => ({
    range: bucketLabels[key],
    count: bucketMap.get(key) || 0,
  }));

  const hardestQuestions = questionPerfRaw.slice(0, 5);
  const easiestQuestions = [...questionPerfRaw].sort((a, b) => b.accuracy - a.accuracy).slice(0, 5);

  return {
    kpis: {
      totalStudents,
      totalExams,
      publishedExams,
      totalAttempts,
      completedAttempts,
      activeAttempts,
      averageScore: round2(summary.avgPercentage || 0),
      passPercentage,
    },
    charts: {
      participationOverTime: participationOverTime.map((p) => ({
        date: p._id,
        count: p.count,
        avgPercentage: round2(p.avgPercentage || 0),
      })),
      scoreDistribution,
      gradeDistribution: gradeDistribution.map((g) => ({
        grade: g._id,
        count: g.count,
        color: g.color || '#2563eb',
      })),
      passVsFail: {
        passed: summary.passCount,
        failed: summary.failCount,
      },
      examComparison,
      hardestQuestions,
      easiestQuestions,
    },
    recentAttempts,
    recentActivity,
    upcomingExams,
  };
}

export async function getExamAnalytics(examId: string) {
  if (!mongoose.isValidObjectId(examId)) {
    throw new AppError('Invalid exam ID.', 400, 'INVALID_ID');
  }

  const exam = await Exam.findById(examId).lean();
  if (!exam) {
    throw new AppError('Examination not found.', 404, 'EXAM_NOT_FOUND');
  }

  const [dashboard, participants] = await Promise.all([
    getDashboardAnalytics({ examId }),
    Result.find({ examId })
      .sort({ submittedAt: -1 })
      .limit(50)
      .populate('studentId', 'name email studentIdCode')
      .select('resultCode marksObtained totalMarks percentage grade passed timeTakenSeconds submittedAt')
      .lean(),
  ]);

  return {
    exam,
    ...dashboard,
    participants,
  };
}

export async function getQuestionAnalyticsList(query: { examId?: string; category?: string }) {
  const match: Record<string, unknown> = {};
  if (query.examId && query.examId !== 'all' && mongoose.isValidObjectId(query.examId)) {
    match.examId = new mongoose.Types.ObjectId(query.examId);
  }

  const aggregated = await Result.aggregate([
    { $match: match },
    { $unwind: '$questionBreakdown' },
    {
      $group: {
        _id: '$questionBreakdown.questionId',
        questionCode: { $first: '$questionBreakdown.questionCode' },
        questionText: { $first: '$questionBreakdown.questionText' },
        delivered: { $sum: 1 },
        correct: { $sum: { $cond: ['$questionBreakdown.isCorrect', 1, 0] } },
        skipped: { $sum: { $cond: ['$questionBreakdown.isSkipped', 1, 0] } },
        avgTimeSeconds: { $avg: '$questionBreakdown.timeSpentSeconds' },
      },
    },
    {
      $lookup: {
        from: 'questions',
        localField: '_id',
        foreignField: '_id',
        as: 'questionDoc',
      },
    },
    { $unwind: { path: '$questionDoc', preserveNullAndEmptyArrays: true } },
    ...(query.category && query.category !== 'all'
      ? [{ $match: { 'questionDoc.category': query.category } }]
      : []),
    {
      $project: {
        questionId: '$_id',
        questionCode: 1,
        questionText: 1,
        category: '$questionDoc.category',
        difficulty: '$questionDoc.difficulty',
        delivered: 1,
        correct: 1,
        skipped: 1,
        incorrect: { $subtract: ['$delivered', { $add: ['$correct', '$skipped'] }] },
        accuracyPercentage: {
          $round: [{ $multiply: [{ $divide: ['$correct', '$delivered'] }, 100] }, 2],
        },
        skipPercentage: {
          $round: [{ $multiply: [{ $divide: ['$skipped', '$delivered'] }, 100] }, 2],
        },
        avgTimeSeconds: { $round: ['$avgTimeSeconds', 1] },
      },
    },
    { $sort: { accuracyPercentage: 1 } },
  ]);

  return aggregated;
}

export async function getQuestionPerformanceDetail(questionId: string) {
  if (!mongoose.isValidObjectId(questionId)) {
    throw new AppError('Invalid question ID.', 400, 'INVALID_ID');
  }

  const question = await Question.findById(questionId).lean();
  if (!question) {
    throw new AppError('Question not found.', 404, 'QUESTION_NOT_FOUND');
  }

  const oid = new mongoose.Types.ObjectId(questionId);
  const [summaryAgg, optionDist] = await Promise.all([
    Result.aggregate([
      { $match: { 'questionBreakdown.questionId': oid } },
      { $unwind: '$questionBreakdown' },
      { $match: { 'questionBreakdown.questionId': oid } },
      {
        $group: {
          _id: null,
          delivered: { $sum: 1 },
          correct: { $sum: { $cond: ['$questionBreakdown.isCorrect', 1, 0] } },
          skipped: { $sum: { $cond: ['$questionBreakdown.isSkipped', 1, 0] } },
          avgTimeSeconds: { $avg: '$questionBreakdown.timeSpentSeconds' },
        },
      },
    ]),
    Result.aggregate([
      { $match: { 'questionBreakdown.questionId': oid } },
      { $unwind: '$questionBreakdown' },
      { $match: { 'questionBreakdown.questionId': oid } },
      {
        $group: {
          _id: '$questionBreakdown.selectedAnswer',
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const stats = summaryAgg[0] || { delivered: 0, correct: 0, skipped: 0, avgTimeSeconds: 0 };
  const incorrect = stats.delivered - stats.correct - stats.skipped;

  return {
    question,
    metrics: {
      delivered: stats.delivered,
      correct: stats.correct,
      incorrect,
      skipped: stats.skipped,
      accuracyPercentage: stats.delivered > 0 ? round2((stats.correct / stats.delivered) * 100) : 0,
      avgTimeSeconds: round2(stats.avgTimeSeconds || 0),
    },
    optionDistribution: optionDist.map((o) => ({
      option: o._id || 'Skipped',
      count: o.count,
    })),
  };
}
