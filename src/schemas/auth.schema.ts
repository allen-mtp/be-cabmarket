import { z } from 'zod';

/**
 * Schema validate cho auth.
 * Email chuẩn RFC, password tối thiểu 6 ký tự (đủ mạnh cho app cá nhân,
 * có thể tăng lên 8 + regex nếu cần chính sách khắt khe hơn).
 *
 * Lưu ý: message tiếng Việt để frontend hiển thị trực tiếp cho user.
 */
export const registerSchema = z.object({
  name: z
    .string({ required_error: 'Vui lòng nhập tên' })
    .trim()
    .min(2, 'Tên phải có ít nhất 2 ký tự')
    .max(50, 'Tên không quá 50 ký tự'),
  email: z
    .string({ required_error: 'Vui lòng nhập email' })
    .trim()
    .toLowerCase()
    .email('Email không hợp lệ'),
  password: z
    .string({ required_error: 'Vui lòng nhập mật khẩu' })
    .min(8, 'Mật khẩu phải có ít nhất 8 ký tự')
    .max(72, 'Mật khẩu không quá 72 ký tự')
    .regex(/[a-z]/, 'Phải có ít nhất 1 chữ thường')
    .regex(/[A-Z]/, 'Phải có ít nhất 1 chữ hoa')
    .regex(/[0-9]/, 'Phải có ít nhất 1 chữ số'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
