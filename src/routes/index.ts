import type { Response } from 'express';
import { Router } from 'express';
import authRoutes from './auth.routes.js';
import transactionRoutes from './transaction.routes.js';
import memberRoutes from './member.routes.js';

/**
 * Tập hợp tất cả route dưới tiền tố /api.
 */
const router = Router();

router.get('/health', (_req, res: Response) => {
  res.json({ success: true, data: { status: 'ok', time: new Date().toISOString() } });
});

router.use('/auth', authRoutes);
router.use('/transactions', transactionRoutes);
router.use('/members', memberRoutes);

export default router;
