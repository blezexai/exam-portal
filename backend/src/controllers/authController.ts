import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { getCurrentUser, loginUser, registerStudentAccount } from '../services/authService';
import { env } from '../config/env';

function setAuthCookie(res: Response, token: string) {
  res.cookie('auth_token', token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: 'lax',
    maxAge: 12 * 60 * 60 * 1000,
    path: '/',
  });
}

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const result = await loginUser(email, password, req.ip);
  setAuthCookie(res, result.token);
  res.json({
    success: true,
    message: 'Signed in successfully.',
    data: result,
  });
});

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await registerStudentAccount(req.body);
  setAuthCookie(res, result.token);
  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    data: result,
  });
});

export const logout = asyncHandler(async (_req: Request, res: Response) => {
  res.clearCookie('auth_token', { path: '/' });
  res.json({
    success: true,
    message: 'Logged out successfully.',
  });
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const user = await getCurrentUser(req.user!.sub);
  res.json({
    success: true,
    data: user,
  });
});
