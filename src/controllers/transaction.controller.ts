import type { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess, sendPaginated } from '../utils/response.js';
import { ApiError } from '../utils/ApiError.js';
import { transactionService } from '../services/transaction.service.js';
import type { CreateTransactionInput } from '../schemas/transaction.schema.js';
import type { DashboardQuery, ListTransactionsQuery } from '../schemas/query.schema.js';

/**
 * TransactionController — điều phối request cho Transaction.
 * Lấy userId từ `req.user` (do auth middleware gắn), KHÔNG bao giờ tin userId
 * từ body/query để chống vertical privilege escalation.
 */
export const transactionController = {
  create: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const userId = req.user!.id; // auth middleware đã đảm bảo tồn tại
    const doc = await transactionService.create(userId, req.body as CreateTransactionInput);
    sendSuccess(res, doc, 201);
  }),

  list: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const userId = req.user!.id;
    const query = req.query as unknown as ListTransactionsQuery; // đã validate qua middleware
    const result = await transactionService.list(userId, query);
    sendPaginated(res, result.data, result.meta, 200);
  }),

  update: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const userId = req.user!.id;
    const id = req.params.id;
    if (!id || !mongoose.isValidObjectId(id)) {
      throw ApiError.badRequest('ID giao dịch không hợp lệ');
    }
    const doc = await transactionService.update(userId, id, req.body as CreateTransactionInput);
    sendSuccess(res, doc, 200);
  }),

  remove: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const userId = req.user!.id;
    const id = req.params.id;

    // Validate ObjectId sớm để trả 400 rõ ràng thay vì lỗi 500 CastError.
    if (!id || !mongoose.isValidObjectId(id)) {
      throw ApiError.badRequest('ID giao dịch không hợp lệ');
    }

    await transactionService.delete(userId, id);
    // 204 No Content — frontend chỉ cần biết thành công để refetch.
    res.status(204).send();
  }),

  removeMany: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const userId = req.user!.id;
    const { ids } = req.body as { ids: string[] };

    if (!Array.isArray(ids) || ids.length === 0) {
      throw ApiError.badRequest('Danh sách ID không hợp lệ');
    }

    const invalidIds = ids.filter((id) => !mongoose.isValidObjectId(id));
    if (invalidIds.length > 0) {
      throw ApiError.badRequest(`ID giao dịch không hợp lệ: ${invalidIds.join(', ')}`);
    }

    const result = await transactionService.deleteMany(userId, ids);
    sendSuccess(res, result, 200);
  }),

  dashboard: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const userId = req.user!.id;
    const { month, year } = req.query as unknown as DashboardQuery; // đã validate
    const data = await transactionService.getDashboard(userId, month, year);
    sendSuccess(res, data, 200);
  }),
};
