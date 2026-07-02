import { Router } from 'express';
import { transactionController } from '../controllers/transaction.controller.js';
import { auth } from '../middlewares/auth.middleware.js';
import { validate, validateQuery } from '../middlewares/validate.middleware.js';
import { createTransactionSchema } from '../schemas/transaction.schema.js';
import { dashboardQuerySchema, listTransactionsQuerySchema } from '../schemas/query.schema.js';

/**
 * Transaction routes — TẤT CẢ đều cần xác thực (auth middleware).
 *
 *   GET    /api/transactions            -> list (có filter tháng/năm + phân trang)
 *   POST   /api/transactions            -> tạo giao dịch
 *   GET    /api/transactions/dashboard  -> dữ liệu biểu đồ/tổng quan
 *   DELETE /api/transactions/:id        -> xóa giao dịch
 *
 * Lưu ý thứ tự: route `/dashboard` phải đứng TRƯỚC `/:id` (nếu có) để không bị
 * khớp nhầm "dashboard" thành id. Ở đây không có GET /:id nên không bắt buộc,
 * nhưng đặt `/dashboard` trước là thói quen an toàn.
 */
const router = Router();

router.use(auth); // bảo vệ toàn bộ route bên dưới

router.get('/dashboard', validateQuery(dashboardQuerySchema), transactionController.dashboard);

router.get('/', validateQuery(listTransactionsQuerySchema), transactionController.list);
router.post('/', validate(createTransactionSchema), transactionController.create);
router.put('/:id', validate(createTransactionSchema), transactionController.update);
router.delete('/batch', transactionController.removeMany);
router.delete('/:id', transactionController.remove);

export default router;
