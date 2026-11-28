import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import * as examService from '../services/examService';
import * as attemptService from '../services/attemptService';
import { env } from '../config/env';

export const getPublicExams = asyncHandler(async (_req: Request, res: Response) => {
  const exams = await examService.listPublicExams();
  res.json({ success: true, data: exams });
});

export const getPublicExam = asyncHandler(async (req: Request, res: Response) => {
  const exam = await examService.getPublicExamById(String(req.params.examId));
  res.json({ success: true, data: exam });
});

export const registerForExam = asyncHandler(async (req: Request, res: Response) => {
  const data = await attemptService.registerForExam(String(req.params.examId), req.body, req.user);
  res.status(201).json({
    success: true,
    message: data.hasActiveAttempt
      ? 'An active attempt was found and is ready to resume.'
      : 'Registration completed successfully.',
    data,
  });
});

export const startExam = asyncHandler(async (req: Request, res: Response) => {
  const result = await attemptService.startExamAttempt(
    String(req.params.examId),
    req.body,
    req.user,
    {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    }
  );

  res.cookie('attempt_token', result.attemptToken, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    maxAge: 12 * 60 * 60 * 1000,
    path: '/',
  });

  res.status(201).json({
    success: true,
    message: result.resumed ? 'Examination resumed.' : 'Examination started.',
    data: result,
  });
});

export const getAttempt = asyncHandler(async (req: Request, res: Response) => {
  const data = await attemptService.getAttemptWorkspace(String(req.params.attemptId));
  res.json({ success: true, data });
});

export const saveAnswer = asyncHandler(async (req: Request, res: Response) => {
  const data = await attemptService.saveAttemptAnswer(String(req.params.attemptId), req.body);
  res.json({ success: true, data });
});

export const submitAttempt = asyncHandler(async (req: Request, res: Response) => {
  const submissionType = req.body?.submissionType || 'manual';
  const data = await attemptService.finalizeAndEvaluateAttempt(String(req.params.attemptId), submissionType);
  res.json({
    success: true,
    message: 'Examination submitted successfully.',
    data,
  });
});
