import express from 'express';
import cookieParser from 'cookie-parser';
import { Router } from 'express';

import { errorMiddleware } from '../middlewares/error.middleware.js';
import { notFound } from '../middlewares/notFound.middleware.js';
import { authController } from '../controllers/auth.controller.js';
import { auth } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { registerSchema, loginSchema } from '../schemas/auth.schema.js';
import transactionRoutes from '../routes/transaction.routes.js';
import memberRoutes from '../routes/member.routes.js';

function authRoutes(): Router {
  const router = Router();
  router.post('/register', validate(registerSchema), authController.register);
  router.post('/login', validate(loginSchema), authController.login);
  router.get('/me', auth, authController.me);
  router.post('/logout', authController.logout);
  return router;
}

export function createTestApp(): express.Application {
  const app = express();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());

  const api = Router();
  api.get('/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok', time: new Date().toISOString() } });
  });
  api.use('/auth', authRoutes());
  api.use('/transactions', transactionRoutes);
  api.use('/members', memberRoutes);

  app.use('/api', api);
  app.use(notFound);
  app.use(errorMiddleware);

  return app;
}
