import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function csrfOriginGuard(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method) || env.isTest) {
    return next();
  }

  // Cookie-authenticated mutations must carry matching Origin/Referer or X-Requested-With header
  const hasAuthCookie = Boolean(req.cookies?.auth_token || req.cookies?.attempt_token);
  const hasBearer = req.headers.authorization?.startsWith('Bearer ');
  if (!hasAuthCookie || hasBearer) {
    return next();
  }

  const origin = req.headers.origin;
  const host = req.get('x-forwarded-host') || req.get('host');
  const isSameHost =
    Boolean(origin && host) && (origin === `https://${host}` || origin === `http://${host}`);

  const allowedOrigins = env.frontendOrigin.split(',').map((o) => o.trim());
  if (origin && !isSameHost && !allowedOrigins.includes(origin)) {
    return next(new AppError('Cross-origin state-changing request blocked.', 403, 'CSRF_BLOCKED'));
  }

  next();
}
