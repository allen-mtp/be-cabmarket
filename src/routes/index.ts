import type { Request, Response } from 'express';
import { Router } from 'express';
import authRoutes from './auth.routes.js';
import transactionRoutes from './transaction.routes.js';
import memberRoutes from './member.routes.js';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  res.json({ success: true, data: { name: 'CabMarket API', version: '1.0.0' } });
});

router.get('/health', (_req, res: Response) => {
  res.json({ success: true, data: { status: 'ok', time: new Date().toISOString() } });
});

router.use('/auth', authRoutes);
router.use('/transactions', transactionRoutes);
router.use('/members', memberRoutes);

export default router;
