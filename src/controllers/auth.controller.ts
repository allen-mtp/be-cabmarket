import type { Request, Response, NextFunction } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { setAuthCookie, clearAuthCookie } from '../utils/cookie.js';
import { authService } from '../services/auth.service.js';
import type { RegisterInput, LoginInput } from '../schemas/auth.schema.js';

/**
 * AuthController — nhận Request, gọi Service, trả Response.
 * Không chứa logic nghiệp vụ, chỉ orchestrate (điều phối) + format response.
 */
export const authController = {
  register: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const result = await authService.register(req.body as RegisterInput);
    setAuthCookie(res, result.token);
    sendSuccess(res, { user: result.user }, 201);
  }),

  login: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const result = await authService.login(req.body as LoginInput);
    setAuthCookie(res, result.token);
    sendSuccess(res, { user: result.user, token: result.token }, 200);
  }),

  me: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    sendSuccess(res, { user: { id: req.user!.id, email: req.user!.email } }, 200);
  }),

  /**
   * Logout — xoá httpOnly cookie chứa JWT.
   */
  logout: asyncHandler(async (_req: Request, res: Response, _next: NextFunction) => {
    clearAuthCookie(res);
    sendSuccess(res, { message: 'Đã đăng xuất' }, 200);
  }),
};
