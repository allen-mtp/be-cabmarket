import { SettlementModel } from '../models/Settlement.model.js';

export const settlementRepository = {
  async getAll(userId: string): Promise<{ name: string; amount: number }[]> {
    const docs = await SettlementModel.find({ userId }).select('name amount').lean().exec();
    return docs.map((d) => ({ name: d.name, amount: d.amount }));
  },

  async set(userId: string, name: string, amount: number): Promise<void> {
    await SettlementModel.updateOne(
      { userId, name },
      { $set: { amount } },
      { upsert: true },
    ).exec();
  },
};