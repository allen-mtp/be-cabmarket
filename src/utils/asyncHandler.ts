import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { ApiError } from './ApiError.js';

/**
 * asyncHandler — bọc các route handler async để mọi throw (bao gồm ApiError)
 * tự động được forward sang global error middleware qua `next(err)`.
 * Tránh phải viết `try/catch(next)` lặp đi lặp lại trong từng controller.
 *
 * Cách hoạt động: trả về một handler đồng bộ gọi `Promise.resolve(...).catch(next)`.
 * Vì Express 4 không bắt promise rejection, việc này là bắt buộc.
 */
type AsyncFn = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

export const asyncHandler = (fn: AsyncFn): RequestHandler => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Chuẩn hóa mọi lỗi chưa biết thành ApiError trước khi đưa cho error middleware.
 * Dùng ở các điểm ranh giới (ví dụ parse token) để error handler luôn nhận ApiError.
 */
export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof Error) return new ApiError(500, err.message, { isOperational: false });
  return new ApiError(500, 'Lỗi không xác định', { isOperational: false });
}
