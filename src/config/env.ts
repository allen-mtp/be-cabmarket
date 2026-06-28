import 'dotenv/config';
import { z } from 'zod';

/**
 * Kiểm tra & parse toàn bộ biến môi trường bằng Zod ngay khi app khởi động.
 * Nếu thiếu hoặc sai định dạng -> throw ngay, app không thể start với config lỗi.
 * Đây là best practice để "fail fast" thay vì lỗi âm ỉ trong runtime.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8000),

  CLIENT_URL: z.string().default('http://localhost:3000'),

  MONGODB_URI: z.string().url().or(z.string().min(1)),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET phải có ít nhất 16 ký tự'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(8).max(15).default(10),

  RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
});

const parsed = envSchema.safeParse(process.env);

export const env = parsed.success
  ? parsed.data
  : (() => {
      console.error('❌ Biến môi trường không hợp lệ:');
      console.error(parsed.error.flatten().fieldErrors);
      if (process.env.VERCEL !== '1') {
        process.exit(1);
      }
      return envSchema.parse({}); // fallback to defaults on Vercel
    })();

export const isProd = env.NODE_ENV === 'production';
export const isDev = env.NODE_ENV === 'development';

function parseJwtExpiry(expiresIn: string): number {
  const match = expiresIn.match(/^(\d+)([smhd])$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const value = Number(match[1]!);
  const unit = match[2]!;
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * multipliers[unit]!;
}

export const JWT_EXPIRY_MS = parseJwtExpiry(env.JWT_EXPIRES_IN);

/**
 * Danh sách origin được phép CORS. Hỗ trợ nhiều origin ngăn cách bởi dấu phẩy.
 */
export const corsOrigins: string[] = env.CLIENT_URL.split(',')
  .map((o) => o.trim())
  .filter(Boolean);
