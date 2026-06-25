import type { Request, Response, NextFunction } from 'express';
import type { ZodSchema, z } from 'zod';
import { ApiError } from '../utils/ApiError.js';

/**
 * Factory tạo middleware validate bằng Zod.
 *
 * `validate(schema)` validate `req.body` (dùng cho POST/PUT).
 * `validateQuery(schema)` validate `req.query` (mọi giá trị query đều là string
 * từ URL, nên schema cần `coerce` sang number nếu cần).
 *
 * Khi lỗi, ném ApiError 422 với `details` chứa field-level errors để frontend
 * hiển thị đúng lỗi từng trường (khớp shape `details` mà frontend expect).
 */
export function validate<T>(
  schema: ZodSchema<T>,
): (req: Request, _res: Response, next: NextFunction) => void {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(ApiError.unprocessable('Dữ liệu không hợp lệ', formatZodError(result.error)));
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateQuery<T>(
  schema: ZodSchema<T>,
): (req: Request, _res: Response, next: NextFunction) => void {
  return (req, _res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(ApiError.badRequest('Tham số truy vấn không hợp lệ', formatZodError(result.error)));
      return;
    }
    // Gán kết quả đã coerce (number...) trở lại req.query. Ép kiểu qua unknown
    // vì ParsedQs mặc định là record string, còn T có thể chứa number.
    req.query = result.data as unknown as typeof req.query;
    next();
  };
}

/**
 * Biến ZodError thành object { field: message[] } dễ dùng cho frontend.
 */
function formatZodError(error: z.ZodError): Record<string, string[]> {
  return error.flatten().fieldErrors as Record<string, string[]>;
}
