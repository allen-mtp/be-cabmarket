import { z } from 'zod';

/**
 * Schema cho roster thành viên (PUT /api/members).
 * - Mỗi tên: 1..30 ký tự, trim.
 * - Tối đa 30 thành viên để tránh lạm dụng.
 * - Loại trùng (case-insensitive) được xử lý ở service.
 */
export const updateMembersSchema = z.object({
  members: z
    .array(z.string().trim().min(1, 'Tên không được để trống').max(30, 'Tên không quá 30 ký tự'))
    .max(30, 'Tối đa 30 thành viên'),
});

export type UpdateMembersInput = z.infer<typeof updateMembersSchema>;

/** Schema đánh dấu một thành viên đã trả (không hỗ trợ hoàn tác). */
export const settleMemberSchema = z.object({
  name: z.string().trim().min(1, 'Thiếu tên thành viên').max(50),
});

export type SettleMemberInput = z.infer<typeof settleMemberSchema>;

/** Query chi tiêu (mọi giá trị query là string -> coerce). */
export const spendingQuerySchema = z.object({
  mode: z.enum(['month', 'all']).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

export type SpendingQuery = z.infer<typeof spendingQuerySchema>;
