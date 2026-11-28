import { Request, Response, NextFunction } from 'express';
import { verifyAuthToken } from '../utils/crypto';
import { AppError } from '../utils/AppError';
import { AuthJwtPayload, UserRole } from '../types';
import { User } from '../models/User';

declare global {
  namespace Express {
    interface Request {
      user?: AuthJwtPayload;
      attemptToken?: string;
    }
  }
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && req.cookies.auth_token) {
    return String(req.cookies.auth_token);
  }
  return null;
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    return next();
  }
  try {
    const payload = verifyAuthToken(token);
    const user = await User.findById(payload.sub).select('status role email name').lean();
    if (user && user.status === 'active') {
      req.user = {
        sub: String(user._id),
        email: user.email,
        role: user.role,
        name: user.name,
      };
    }
  } catch {
    // Invalid optional token is ignored
  }
  next();
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    return next(new AppError('Authentication required. Please log in.', 401, 'UNAUTHORIZED'));
  }
  try {
    const payload = verifyAuthToken(token);
    const user = await User.findById(payload.sub).select('status role email name').lean();
    if (!user) {
      return next(new AppError('User account no longer exists.', 401, 'UNAUTHORIZED'));
    }
    if (user.status !== 'active') {
      return next(new AppError('Your account is inactive or suspended.', 403, 'ACCOUNT_INACTIVE'));
    }
    req.user = {
      sub: String(user._id),
      email: user.email,
      role: user.role,
      name: user.name,
    };
    next();
  } catch {
    next(new AppError('Invalid or expired authentication session.', 401, 'INVALID_TOKEN'));
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }
    if (!roles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action.', 403, 'FORBIDDEN'));
    }
    next();
  };
}
