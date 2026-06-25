import type { Request, Response, NextFunction } from 'express';
import { ApiError } from '../utils/ApiError.js';

/**
 * 404 handler — chạy sau tất cả route. Trả ApiError cho error middleware xử lý
 * (giữ shape lỗi thống nhất thay vì HTML mặc định của Express).
 */
export function notFound(req: Request, _res: Response, next: NextFunction): void {
  next(ApiError.notFound(`Không tìm thấy route: ${req.method} ${req.originalUrl}`));
}
