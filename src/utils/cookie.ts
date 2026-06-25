import type { Response } from 'express';
import { isProd, JWT_EXPIRY_MS } from '../config/env.js';

export const COOKIE_NAME = 'cabmarket_token';

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: JWT_EXPIRY_MS,
    path: '/',
  });
}

export function clearAuthCookie(res: Response): void {
  res.cookie(COOKIE_NAME, '', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: 0,
    path: '/',
  });
}
