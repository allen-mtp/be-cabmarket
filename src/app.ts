import type { Request, Response } from 'express';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import hpp from 'hpp';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import { env, corsOrigins, isProd } from './config/env.js';
import { connectDB } from './config/db.js';
import routes from './routes/index.js';
import { notFound } from './middlewares/notFound.middleware.js';
import { errorMiddleware } from './middlewares/error.middleware.js';

let dbConnected = false;

/**
 * Tạo & cấu hình Express app (không start server).
 * Tách riêng khỏi index.ts để dễ dùng cho integration test (supertest) mà
 * không cần mở port thật.
 */
export function createApp(): express.Application {
  const app = express();

  // Lazy DB connect on first request (serverless-friendly)
  app.use(async (_req, _res, next) => {
    if (!dbConnected) {
      await connectDB();
      dbConnected = true;
    }
    next();
  });

  // ── Security & parsing middlewares ───────────────────────
  app.set('trust proxy', 1); // behind reverse proxy (nginx/vercel) -> lấy IP thật
  app.use(
    helmet({
      contentSecurityPolicy: isProd
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", 'data:', 'https:'],
              connectSrc: ["'self'"],
              fontSrc: ["'self'"],
              objectSrc: ["'none'"],
              frameSrc: ["'none'"],
            },
          }
        : false,
    }),
  );
  app.use(
    cors({
      origin(origin, cb) {
        // Cho phép same-origin/server-to-server (không có origin) + whitelist.
        if (!origin || corsOrigins.includes(origin)) return cb(null, true);
        cb(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Cookie'],
      exposedHeaders: ['Set-Cookie'],
    }),
  );
  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Chống NoSQL injection (loại bỏ $ / . trong body/query) & HTTP param pollution.
  app.use(mongoSanitize());
  app.use(hpp());

  // Logging HTTP. Dùng 'tiny' ở dev cho gọn, có thể đổi sang custom format.
  app.use(morgan(isProd ? 'combined' : 'dev'));

  // Rate limit toàn app để chống brute-force / abuse.
  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        message: 'Quá nhiều yêu cầu, vui lòng thử lại sau.',
        code: 'RATE_LIMITED',
      },
    }),
  );

  // ── Routes ───────────────────────────────────────────────
  app.get('/', (_req: Request, res: Response) => {
    res.json({ success: true, data: { name: 'CabMarket API', version: '1.0.0' } });
  });

  app.use('/api', routes);

  // ── Error handling (phải đặt sau cùng) ───────────────────
  app.use(notFound); // 404 cho route không khớp
  app.use(errorMiddleware); // handler tập trung

  return app;
}
