import { z } from 'zod';

/**
 * Schema cho Transaction (chia tiền). Căn chỉnh đúng contract frontend
 * (src/lib/validations/transaction.ts) để validate nhất quán 2 đầu.
 *
 * Quy tắc:
 *  - payer: bắt buộc (người trả).
 *  - participants: ít nhất 1 người đi (dùng để chia tiền).
 *  - session: BẮT BUỘC khi category = 'taxi', không cho phép với 'market'
 *    (kiểm tra qua superRefine).
 */
export const createTransactionSchema = z
  .object({
    amount: z
      .number({ invalid_type_error: 'Số tiền phải là số', required_error: 'Vui lòng nhập số tiền' })
      .int('Số tiền phải là số nguyên')
      .positive('Số tiền phải lớn hơn 0')
      .max(1_000_000_000, 'Số tiền quá lớn'),
    category: z.enum(['taxi', 'market'], {
      errorMap: () => ({ message: 'Danh mục phải là "taxi" hoặc "market"' }),
    }),
    date: z
      .string({ required_error: 'Vui lòng chọn ngày' })
      .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Ngày không hợp lệ'),
    payer: z
      .string({ required_error: 'Vui lòng chọn người trả' })
      .trim()
      .min(1, 'Vui lòng chọn người trả')
      .max(50, 'Tên người trả không quá 50 ký tự'),
    participants: z
      .array(z.string().trim().min(1).max(50))
      .min(1, 'Cần ít nhất 1 người đi')
      .refine(
        (arr) => new Set(arr.map((s) => s.toLowerCase())).size === arr.length,
        'Danh sách người đi không được trùng',
      ),
    session: z.enum(['sang', 'chieu']).optional(),
    note: z.string().trim().max(255, 'Ghi chú không quá 255 ký tự').optional(),
  })
  .superRefine((data, ctx) => {
    if (data.category === 'taxi' && !data.session) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['session'],
        message: 'Vui lòng chọn buổi đi',
      });
    }
    if (data.category === 'market' && !data.note?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['note'],
        message: 'Vui lòng nhập nội dung sinh hoạt',
      });
    }
  });

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
