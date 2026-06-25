import http from 'node:http';
import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';

/**
 * Entry point: kết nối DB, start HTTP server, xử lý graceful shutdown.
 * Tách createApp() ra để test không phụ thuộc DB/port.
 */
async function bootstrap(): Promise<void> {
  try {
    await connectDB();
  } catch (err) {
    logger.error('Không thể kết nối MongoDB, thoát.', err);
    process.exit(1);
  }

  const app = createApp();
  const server = http.createServer(app);

  server.listen(env.PORT, () => {
    logger.info(`🚀 Server chạy tại http://localhost:${env.PORT} (${env.NODE_ENV})`);
    logger.info(`   API base: http://localhost:${env.PORT}/api`);
  });

  // ── Graceful shutdown ────────────────────────────────────
  // Bắt SIGINT/SIGTERM (Ctrl+C, deploy rolling) để đóng server & DB gọn gàng,
  // tránh đứt request đang xử lý dở.
  const shutdown = (signal: string) => {
    logger.info(`Nhận ${signal}, đang tắt server...`);
    server.close(async () => {
      await disconnectDB();
      logger.info('Đã tắt an toàn. Tạm biệt!');
      process.exit(0);
    });
    // Buộc thoát nếu sau 10s vẫn chưa xong (request treo).
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  // Bắt lỗi không đồng bộ không được xử lý để không crash âm thầm.
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled Rejection:', reason);
  });
  process.on('uncaughtException', (err) => {
    logger.error('Uncaught Exception:', err);
    // Với uncaughtException nên restart process (PM2/docker sẽ restart lại).
    shutdown('uncaughtException');
  });
}

bootstrap();
