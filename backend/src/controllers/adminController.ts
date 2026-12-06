import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import * as resultService from '../services/resultService';
import * as examService from '../services/examService';
import * as questionService from '../services/questionService';
import * as studentService from '../services/studentService';
import * as analyticsService from '../services/analyticsService';
import * as exportService from '../services/exportService';
import * as settingsService from '../services/settingsService';
import { AuditLog } from '../models/AuditLog';
import { buildPaginationMeta, parsePagination } from '../utils/pagination';
import { AppError } from '../utils/AppError';

// Student & Public Result Controllers
export const getResult = asyncHandler(async (req: Request, res: Response) => {
  const accessToken =
    typeof req.query.token === 'string'
      ? req.query.token
      : typeof req.headers['x-result-token'] === 'string'
      ? req.headers['x-result-token']
      : undefined;
  const attemptToken =
    typeof req.headers['x-attempt-token'] === 'string'
      ? req.headers['x-attempt-token']
      : req.cookies?.attempt_token;

  const data = await resultService.getResultForViewer(String(req.params.resultId), {
    user: req.user,
    accessToken,
    attemptToken,
  });
  res.json({ success: true, data });
});

export const lookupResultExams = asyncHandler(async (req: Request, res: Response) => {
  const identifier = String(req.body?.identifier || '').trim();
  if (!identifier) {
    throw new AppError('Email address or mobile number is required.', 400, 'BAD_REQUEST');
  }
  const data = await resultService.lookupAttemptedExamsByIdentifier(identifier);
  res.json({ success: true, data });
});

export const lookupResult = asyncHandler(async (req: Request, res: Response) => {
  const { resultId, resultCode, identifier, email } = req.body || {};
  if ((!resultId && !resultCode) || (!identifier && !email)) {
    throw new AppError('Please provide your email/mobile number and select an examination.', 400, 'BAD_REQUEST');
  }
  const data = await resultService.lookupResultByIdentifier({
    resultId: resultId ? String(resultId) : undefined,
    resultCode: resultCode ? String(resultCode) : undefined,
    identifier: identifier ? String(identifier) : undefined,
    email: email ? String(email) : undefined,
  });
  res.json({ success: true, data });
});

export const getStudentResults = asyncHandler(async (req: Request, res: Response) => {
  const data = await resultService.listStudentOwnResults(
    req.user!.sub,
    req.query as Record<string, unknown>
  );
  res.json({ success: true, data: data.items, meta: data.meta });
});

// Admin Exam Controllers
export const adminListExams = asyncHandler(async (req: Request, res: Response) => {
  const data = await examService.listAdminExams(req.query as Record<string, unknown>);
  res.json({ success: true, data: data.items, meta: data.meta });
});

export const adminGetExam = asyncHandler(async (req: Request, res: Response) => {
  const data = await examService.getAdminExamById(String(req.params.examId));
  res.json({ success: true, data });
});

export const adminCreateExam = asyncHandler(async (req: Request, res: Response) => {
  const data = await examService.createExam(
    req.body,
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.status(201).json({ success: true, message: 'Examination created.', data });
});

export const adminUpdateExam = asyncHandler(async (req: Request, res: Response) => {
  const data = await examService.updateExam(
    String(req.params.examId),
    req.body,
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Examination updated.', data });
});

export const adminPublishExam = asyncHandler(async (req: Request, res: Response) => {
  const data = await examService.publishExam(
    String(req.params.examId),
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Examination published.', data });
});

export const adminCloseExam = asyncHandler(async (req: Request, res: Response) => {
  const data = await examService.closeExam(
    String(req.params.examId),
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Examination closed.', data });
});

export const adminScheduleExam = asyncHandler(async (req: Request, res: Response) => {
  const data = await examService.scheduleExam(
    String(req.params.examId),
    req.body.startDate,
    req.body.endDate,
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Examination scheduled.', data });
});

export const adminDuplicateExam = asyncHandler(async (req: Request, res: Response) => {
  const data = await examService.duplicateExam(
    String(req.params.examId),
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.status(201).json({ success: true, message: 'Examination duplicated.', data });
});

export const adminDeleteExam = asyncHandler(async (req: Request, res: Response) => {
  await examService.deleteExam(
    String(req.params.examId),
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Examination deleted.' });
});

export const adminPreviewExam = asyncHandler(async (req: Request, res: Response) => {
  const data = await examService.getExamPreviewForAdmin(String(req.params.examId));
  res.json({ success: true, data });
});

// Admin Question Controllers
export const adminListQuestions = asyncHandler(async (req: Request, res: Response) => {
  const data = await questionService.listQuestions(req.query);
  res.json({
    success: true,
    data: data.items,
    categories: data.categories,
    meta: data.meta,
  });
});

export const adminGetQuestion = asyncHandler(async (req: Request, res: Response) => {
  const data = await questionService.getQuestionById(String(req.params.questionId));
  res.json({ success: true, data });
});

export const adminCreateQuestion = asyncHandler(async (req: Request, res: Response) => {
  const data = await questionService.createQuestion(
    req.body,
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.status(201).json({
    success: true,
    message: 'Question created.',
    warning: data.duplicateWarning,
    data: data.question,
  });
});

export const adminUpdateQuestion = asyncHandler(async (req: Request, res: Response) => {
  const data = await questionService.updateQuestion(
    String(req.params.questionId),
    req.body,
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Question updated.', data });
});

export const adminPublishQuestion = asyncHandler(async (req: Request, res: Response) => {
  const data = await questionService.changeQuestionStatus(
    String(req.params.questionId),
    'published',
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Question published.', data });
});

export const adminUnpublishQuestion = asyncHandler(async (req: Request, res: Response) => {
  const data = await questionService.changeQuestionStatus(
    String(req.params.questionId),
    'draft',
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Question moved to draft.', data });
});

export const adminArchiveQuestion = asyncHandler(async (req: Request, res: Response) => {
  const data = await questionService.changeQuestionStatus(
    String(req.params.questionId),
    'archived',
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Question archived.', data });
});

export const adminDeleteQuestion = asyncHandler(async (req: Request, res: Response) => {
  await questionService.deleteQuestion(
    String(req.params.questionId),
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Question deleted.' });
});

export const adminBulkQuestions = asyncHandler(async (req: Request, res: Response) => {
  const data = await questionService.bulkQuestionAction(
    req.body.questionIds,
    req.body.action,
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: `Updated ${data.updatedCount} questions.`, data });
});

export const adminImportQuestions = asyncHandler(async (req: Request, res: Response) => {
  const { fileBase64, filename } = req.body;
  if (!fileBase64 || !filename) {
    throw new AppError('fileBase64 and filename are required for import.', 400, 'BAD_REQUEST');
  }
  const buffer = Buffer.from(String(fileBase64), 'base64');
  const data = await questionService.importQuestionsFromBuffer(
    buffer,
    String(filename),
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.status(201).json({
    success: true,
    message: `Imported ${data.importedCount} questions.`,
    data,
  });
});

export const adminExportQuestions = asyncHandler(async (req: Request, res: Response) => {
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const result = await questionService.exportQuestionsWorkbook(format, req.query);
  res.setHeader('Content-Type', result.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
  res.send(result.buffer);
});

// Admin Student Controllers
export const adminListStudents = asyncHandler(async (req: Request, res: Response) => {
  const data = await studentService.listAdminStudents(req.query as Record<string, unknown>);
  res.json({ success: true, data: data.items, meta: data.meta });
});

export const adminGetStudent = asyncHandler(async (req: Request, res: Response) => {
  const data = await studentService.getAdminStudentDetail(String(req.params.studentId));
  res.json({ success: true, data });
});

export const adminUpdateStudent = asyncHandler(async (req: Request, res: Response) => {
  const data = await studentService.updateAdminStudent(
    String(req.params.studentId),
    req.body,
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Student updated.', data });
});

export const adminExportStudents = asyncHandler(async (req: Request, res: Response) => {
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const result = await studentService.exportStudentsWorkbook(
    format,
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.setHeader('Content-Type', result.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
  res.send(result.buffer);
});

// Admin Results Controllers
export const adminListResults = asyncHandler(async (req: Request, res: Response) => {
  const data = await resultService.listAdminResults(req.query as Record<string, unknown>);
  res.json({ success: true, data: data.items, meta: data.meta });
});

export const adminGetResult = asyncHandler(async (req: Request, res: Response) => {
  const data = await resultService.getAdminResultDetail(String(req.params.resultId));
  res.json({ success: true, data });
});

export const adminAdjustResult = asyncHandler(async (req: Request, res: Response) => {
  const data = await resultService.adjustResultScore(
    String(req.params.resultId),
    req.body.newMarks,
    req.body.reason,
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Result score adjusted and logged.', data });
});

export const adminExportResults = asyncHandler(async (req: Request, res: Response) => {
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const result = await exportService.exportResultsWorkbook(
    format,
    {
      examId: req.query.examId ? String(req.query.examId) : undefined,
      passed: req.query.passed ? String(req.query.passed) : undefined,
      grade: req.query.grade ? String(req.query.grade) : undefined,
      startDate: req.query.startDate ? String(req.query.startDate) : undefined,
      endDate: req.query.endDate ? String(req.query.endDate) : undefined,
    },
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.setHeader('Content-Type', result.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
  res.send(result.buffer);
});

// Admin Analytics Controllers
export const adminDashboardAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const data = await analyticsService.getDashboardAnalytics({
    examId: req.query.examId ? String(req.query.examId) : undefined,
    startDate: req.query.startDate ? String(req.query.startDate) : undefined,
    endDate: req.query.endDate ? String(req.query.endDate) : undefined,
  });
  res.json({ success: true, data });
});

export const adminExamAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const data = await analyticsService.getExamAnalytics(String(req.params.examId));
  res.json({ success: true, data });
});

export const adminQuestionsAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const data = await analyticsService.getQuestionAnalyticsList({
    examId: req.query.examId ? String(req.query.examId) : undefined,
    category: req.query.category ? String(req.query.category) : undefined,
  });
  res.json({ success: true, data });
});

export const adminQuestionAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const data = await analyticsService.getQuestionPerformanceDetail(String(req.params.questionId));
  res.json({ success: true, data });
});

// Audit Logs & Settings Controllers
export const adminAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>, 25, 100);
  const filter: Record<string, unknown> = {};
  if (req.query.entityType && req.query.entityType !== 'all') {
    filter.entityType = String(req.query.entityType);
  }
  if (req.query.action && req.query.action !== 'all') {
    filter.action = String(req.query.action);
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ timestamp: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);

  res.json({ success: true, data: logs, meta: buildPaginationMeta(page, limit, total) });
});

export const adminGetSettings = asyncHandler(async (_req: Request, res: Response) => {
  const settings = await settingsService.getSystemSettings();
  res.json({ success: true, data: settings });
});

export const adminUpdateSettings = asyncHandler(async (req: Request, res: Response) => {
  const settings = await settingsService.updateSystemSettings(
    req.body,
    { id: req.user!.sub, email: req.user!.email },
    req.ip
  );
  res.json({ success: true, message: 'Settings updated.', data: settings });
});
