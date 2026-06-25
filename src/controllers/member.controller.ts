import type { Request, Response, NextFunction } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import { memberService } from '../services/member.service.js';
import type {
  SettleMemberInput,
  SpendingQuery,
  UpdateMembersInput,
} from '../schemas/member.schema.js';

/**
 * MemberController — roster thành viên của user hiện tại.
 * userId luôn lấy từ token (req.user), không tin client.
 */
export const memberController = {
  list: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const userId = req.user!.id;
    const members = await memberService.list(userId);
    sendSuccess(res, { members }, 200);
  }),

  update: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const userId = req.user!.id;
    const members = await memberService.update(userId, req.body as UpdateMembersInput);
    sendSuccess(res, { members }, 200);
  }),

  balances: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const userId = req.user!.id;
    const balances = await memberService.getBalances(userId);
    sendSuccess(res, { balances }, 200);
  }),

  settle: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const userId = req.user!.id;
    const { name } = req.body as SettleMemberInput;
    const balances = await memberService.markPaid(userId, name);
    sendSuccess(res, { balances }, 200);
  }),

  spending: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const userId = req.user!.id;
    const { mode, month, year } = req.query as unknown as SpendingQuery;
    const data = await memberService.getSpending(userId, month, year, mode);
    sendSuccess(res, data, 200);
  }),
};
