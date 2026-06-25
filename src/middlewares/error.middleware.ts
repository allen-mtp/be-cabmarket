import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';
import { isProd } from '../config/env.js';
import { logger } from '../utils/logger.js';

/**
 * Global Error Handler — middleware 4-argument cuối cùng của Express.
 * Mọi lỗi (ApiError, ZodError, Mongoose error, Error thường) đều hội tụ ở đây
 * và trả về JSON đồng nhất:
 *   { success: false, message, code, details? }
 *
 * Nguyên tắc:
 *  - Lỗi "operational" (dự kiến): log ở level warn, không leak stack.
 *  - Lỗi không operational / 500: log error + stack, che message ở production.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  let apiError: ApiError;

  if (err instanceof ApiError) {
    apiError = err;
  } else if (err instanceof ZodError) {
    // Fallback nếu có chỗ validate Zod quăng thẳng thay vì qua middleware.
    apiError = ApiError.unprocessable(
      'Dữ liệu không hợp lệ',
      err.flatten().fieldErrors as Record<string, string[]>,
    );
  } else if (err instanceof mongoose.Error.ValidationError) {
    const details: Record<string, string[]> = {};
    for (const [field, value] of Object.entries(err.errors)) {
      details[field] = [value.message];
    }
    apiError = ApiError.unprocessable('Dữ liệu không hợp lệ', details);
  } else if (err instanceof mongoose.Error.CastError) {
    // Ví dụ: ObjectId không hợp lệ -> 400 thay vì 500.
    apiError = ApiError.badRequest(`Giá trị không hợp lệ cho trường '${err.path}'`);
  } else if (err instanceof Error && 'code' in err && (err as { code: number }).code === 11000) {
    // Mongoose duplicate key (unique index).
    apiError = ApiError.conflict(
      'Dữ liệu đã tồn tại',
      (err as unknown as { keyValue?: Record<string, unknown> }).keyValue,
    );
  } else if (err instanceof Error) {
    apiError = ApiError.internal(isProd ? 'Lỗi máy chủ nội bộ' : err.message);
  } else {
    apiError = ApiError.internal('Lỗi không xác định');
  }

  // Logging
  if (apiError.statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl} -> ${apiError.statusCode}`, {
      message: apiError.message,
      stack: err instanceof Error ? err.stack : undefined,
    });
  } else {
    logger.warn(`${req.method} ${req.originalUrl} -> ${apiError.statusCode}: ${apiError.message}`);
  }

  // Response body
  const body: {
    success: false;
    message: string;
    code: string;
    details?: Record<string, unknown>;
    stack?: string;
  } = {
    success: false,
    message: apiError.message,
    code: apiError.code,
  };

  if (apiError.details) body.details = apiError.details;
  // Chỉ expose stack ở dev để debug.
  if (!isProd && apiError.statusCode >= 500 && err instanceof Error) {
    body.stack = err.stack;
  }

  res.status(apiError.statusCode).json(body);
}
