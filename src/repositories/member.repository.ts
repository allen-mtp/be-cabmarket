import { Types } from 'mongoose';
import { MemberModel } from '../models/Member.model.js';

export const memberRepository = {
  async getNames(userId: string): Promise<string[]> {
    const doc = await MemberModel.findOne({ userId }).select('names').lean().exec();
    return doc?.names ?? [];
  },

  async setNames(userId: string, names: string[]): Promise<string[]> {
    const doc = await MemberModel.findOneAndUpdate(
      { userId },
      { $set: { names } },
      { upsert: true, new: true, select: 'names' },
    ).exec();
    return doc?.names ?? [];
  },
};