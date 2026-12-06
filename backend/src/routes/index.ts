import { Router } from 'express';
import mongoose from 'mongoose';
import * as authCtrl from '../controllers/authController';
import * as studentExamCtrl from '../controllers/studentExamController';
import * as adminCtrl from '../controllers/adminController';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth';
import { requireAttemptAccess } from '../middleware/attemptGuard';
import { validate } from '../middleware/validate';
import { authRateLimiter, examActionRateLimiter } from '../middleware/rateLimiter';
import { loginSchema, studentAccountRegisterSchema } from '../validators/authValidators';
import {
  examRegistrationSchema,
  saveAnswerSchema,
  startExamSchema,
  submitAttemptSchema,
} from '../validators/attemptValidators';
import {
  bulkQuestionActionSchema,
  createQuestionSchema,
  updateQuestionSchema,
} from '../validators/questionValidators';
import {
  createExamSchema,
  scheduleExamSchema,
  updateExamSchema,
} from '../validators/examValidators';
import {
  adjustResultSchema,
  updateSettingsSchema,
  updateStudentSchema,
} from '../validators/adminValidators';

const router = Router();

// Health check endpoint
router.get('/health', (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    success: dbReady,
    status: dbReady ? 'ok' : 'degraded',
    database: dbReady ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  });
});

// Authentication
router.post('/auth/login', authRateLimiter, validate({ body: loginSchema }), authCtrl.login);
router.post('/auth/register', authRateLimiter, validate({ body: studentAccountRegisterSchema }), authCtrl.register);
router.post('/auth/logout', authCtrl.logout);
router.get('/auth/me', requireAuth, authCtrl.me);

// Public & Student Examination Routes
router.get('/exams', studentExamCtrl.getPublicExams);
router.get('/exams/:examId', studentExamCtrl.getPublicExam);
router.post(
  '/exams/:examId/register',
  examActionRateLimiter,
  optionalAuth,
  validate({ body: examRegistrationSchema }),
  studentExamCtrl.registerForExam
);
router.post(
  '/exams/:examId/start',
  examActionRateLimiter,
  optionalAuth,
  validate({ body: startExamSchema }),
  studentExamCtrl.startExam
);

// Exam Attempt Engine Routes
router.get('/attempts/:attemptId', optionalAuth, requireAttemptAccess, studentExamCtrl.getAttempt);
router.put(
  '/attempts/:attemptId/answers',
  examActionRateLimiter,
  optionalAuth,
  requireAttemptAccess,
  validate({ body: saveAnswerSchema }),
  studentExamCtrl.saveAnswer
);
router.post(
  '/attempts/:attemptId/submit',
  examActionRateLimiter,
  optionalAuth,
  requireAttemptAccess,
  validate({ body: submitAttemptSchema }),
  studentExamCtrl.submitAttempt
);

// Results Routes (Confirmation only for candidates; lookups disabled when admin-only)
router.post('/results/lookup/exams', (_req, res) => {
  res.status(403).json({
    success: false,
    code: 'FORBIDDEN',
    message: 'Examination results are restricted to administrators.',
  });
});
router.post('/results/lookup', (_req, res) => {
  res.status(403).json({
    success: false,
    code: 'FORBIDDEN',
    message: 'Examination results are restricted to administrators.',
  });
});
router.get('/results/:resultId', optionalAuth, adminCtrl.getResult);
router.get('/student/results', requireAuth, requireRole('student'), (_req, res) => {
  res.status(403).json({
    success: false,
    code: 'FORBIDDEN',
    message: 'Examination results are restricted to administrators.',
  });
});

// Admin Protected Routes
const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin'));

// Admin Exams
adminRouter.get('/exams', adminCtrl.adminListExams);
adminRouter.post('/exams', validate({ body: createExamSchema }), adminCtrl.adminCreateExam);
adminRouter.get('/exams/:examId', adminCtrl.adminGetExam);
adminRouter.put('/exams/:examId', validate({ body: updateExamSchema }), adminCtrl.adminUpdateExam);
adminRouter.delete('/exams/:examId', adminCtrl.adminDeleteExam);
adminRouter.post('/exams/:examId/publish', adminCtrl.adminPublishExam);
adminRouter.post('/exams/:examId/close', adminCtrl.adminCloseExam);
adminRouter.post('/exams/:examId/schedule', validate({ body: scheduleExamSchema }), adminCtrl.adminScheduleExam);
adminRouter.post('/exams/:examId/duplicate', adminCtrl.adminDuplicateExam);
adminRouter.get('/exams/:examId/preview', adminCtrl.adminPreviewExam);

// Admin Question Bank
adminRouter.get('/questions', adminCtrl.adminListQuestions);
adminRouter.post('/questions', validate({ body: createQuestionSchema }), adminCtrl.adminCreateQuestion);
adminRouter.post('/questions/bulk', validate({ body: bulkQuestionActionSchema }), adminCtrl.adminBulkQuestions);
adminRouter.post('/questions/import', adminCtrl.adminImportQuestions);
adminRouter.get('/questions/export', adminCtrl.adminExportQuestions);
adminRouter.get('/questions/:questionId', adminCtrl.adminGetQuestion);
adminRouter.put('/questions/:questionId', validate({ body: updateQuestionSchema }), adminCtrl.adminUpdateQuestion);
adminRouter.delete('/questions/:questionId', adminCtrl.adminDeleteQuestion);
adminRouter.post('/questions/:questionId/publish', adminCtrl.adminPublishQuestion);
adminRouter.post('/questions/:questionId/unpublish', adminCtrl.adminUnpublishQuestion);
adminRouter.post('/questions/:questionId/archive', adminCtrl.adminArchiveQuestion);

// Admin Students
adminRouter.get('/students', adminCtrl.adminListStudents);
adminRouter.get('/students/export', adminCtrl.adminExportStudents);
adminRouter.get('/students/:studentId', adminCtrl.adminGetStudent);
adminRouter.put('/students/:studentId', validate({ body: updateStudentSchema }), adminCtrl.adminUpdateStudent);

// Admin Results
adminRouter.get('/results', adminCtrl.adminListResults);
adminRouter.get('/results/export', adminCtrl.adminExportResults);
adminRouter.get('/results/:resultId', adminCtrl.adminGetResult);
adminRouter.put('/results/:resultId', validate({ body: adjustResultSchema }), adminCtrl.adminAdjustResult);

// Admin Analytics
adminRouter.get('/analytics/dashboard', adminCtrl.adminDashboardAnalytics);
adminRouter.get('/analytics/exams/:examId', adminCtrl.adminExamAnalytics);
adminRouter.get('/analytics/questions', adminCtrl.adminQuestionsAnalytics);
adminRouter.get('/analytics/questions/:questionId', adminCtrl.adminQuestionAnalytics);

// Admin Audit Logs & Settings
adminRouter.get('/audit-logs', adminCtrl.adminAuditLogs);
adminRouter.get('/settings', adminCtrl.adminGetSettings);
adminRouter.put('/settings', validate({ body: updateSettingsSchema }), adminCtrl.adminUpdateSettings);

router.use('/admin', adminRouter);

export default router;
