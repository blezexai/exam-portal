import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { ExamAttempt } from '../models/ExamAttempt';
import { sha256 } from '../utils/crypto';
import { AppError } from '../utils/AppError';

function extractAttemptToken(req: Request): string | null {
  const headerToken = req.headers['x-attempt-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  if (req.cookies && req.cookies.attempt_token) {
    return String(req.cookies.attempt_token);
  }
  return null;
}

function safeCompareHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

export async function requireAttemptAccess(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const attemptId = String(req.params.attemptId || '');
  if (!attemptId) {
    return next(new AppError('Attempt ID is required.', 400, 'BAD_REQUEST'));
  }

  const attempt = await ExamAttempt.findById(attemptId).select('studentId attemptTokenHash').lean();
  if (!attempt) {
    return next(new AppError('Exam attempt not found.', 404, 'ATTEMPT_NOT_FOUND'));
  }

  // Authenticated student owning the attempt
  if (req.user && req.user.role === 'student' && String(attempt.studentId) === req.user.sub) {
    return next();
  }

  // Or valid attempt token issued when exam started
  const token = extractAttemptToken(req);
  if (token) {
    const incomingHash = sha256(token);
    if (safeCompareHex(incomingHash, attempt.attemptTokenHash)) {
      req.attemptToken = token;
      return next();
    }
  }

  return next(new AppError('Unauthorized access to this examination attempt.', 403, 'FORBIDDEN'));
}
