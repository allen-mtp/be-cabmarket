import type { Response } from 'express';

/**
 * Helper gửi response thành công với shape thống nhất:
 * { success: true, data: T }
 *
 * Frontend chỉ cần đọc `data`. Lỗi thì do error middleware đảm nhiệm shape
 * { success: false, message, code, details? }.
 */
export function sendSuccess<T>(res: Response, data: T, statusCode = 200): Response {
  return res.status(statusCode).json({ success: true, data });
}

/**
 * Helper cho response phân trang theo đúng contract frontend:
 * { success: true, data: T[], meta: { page, limit, total, totalPages } }
 */
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function sendPaginated<T>(
  res: Response,
  data: T[],
  meta: PaginationMeta,
  statusCode = 200,
): Response {
  return res.status(statusCode).json({ success: true, data, meta });
}
