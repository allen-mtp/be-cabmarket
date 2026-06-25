import { z } from 'zod';

/**
 * Schema cho query params của GET /transactions.
 *
 * Quan trọng: mọi giá trị trong `req.query` đều là STRING (vì đến từ URL).
 * Nên dùng `z.coerce.number()` để ép kiểu an toàn, kèm validate range.
 *
 * `category` nhận 'all' để frontend gửi khi không lọc -> ta bỏ filter ở service.
 */
export const listTransactionsQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  category: z.enum(['taxi', 'market', 'all']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;

/** Query cho dashboard: lọc theo tháng/năm (đều optional, coerce từ string). */
export const dashboardQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
