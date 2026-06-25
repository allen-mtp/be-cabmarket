import type { Request, Response, NextFunction } from 'express';
import { ApiError } from '../utils/ApiError.js';
import { verifyToken } from '../utils/jwt.js';
import { COOKIE_NAME } from '../utils/cookie.js';

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header) {
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : header.trim();
    if (token) return token;
  }
  return (req.cookies?.[COOKIE_NAME] as string) ?? null;
}

/**
 * Auth middleware — xác thực JWT từ header `Authorization: Bearer <token>`
 * HOẶC httpOnly cookie.
 */
export function auth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    next(ApiError.unauthorized('Thiếu header Authorization'));
    return;
  }

  try {
    const payload = verifyToken(token);
    req.user = { id: payload.sub, email: payload.email };
    next();
  } catch {
    next(ApiError.unauthorized('Token hết hạn hoặc không hợp lệ'));
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const payload = verifyToken(token);
    req.user = { id: payload.sub, email: payload.email };
  } catch {
    /* bỏ qua token lỗi trong optional auth */
  }
  next();
}
