import { UserModel } from '../models/User.model.js';
import type { UserDocument } from '../types/index.js';

/**
 * UserRepository — lớp truy xuất dữ liệu cho User.
 * Members và Settlements đã chuyển sang collection riêng.
 */
export const userRepository = {
  async findByEmail(email: string, withPassword = false): Promise<UserDocument | null> {
    const query = UserModel.findOne({ email: email.toLowerCase() });
    if (withPassword) query.select('+password +loginAttempts +lockedUntil');
    return query.exec();
  },

  async findById(id: string): Promise<UserDocument | null> {
    return UserModel.findById(id).exec();
  },

  async existsByEmail(email: string): Promise<boolean> {
    const doc = await UserModel.exists({ email: email.toLowerCase() });
    return Boolean(doc);
  },

  async create(data: { name: string; email: string; password: string }): Promise<UserDocument> {
    const user = new UserModel(data);
    await user.save();
    return user;
  },

  async incrementLoginAttempts(userId: string): Promise<void> {
    const MAX_ATTEMPTS = 5;
    const LOCK_DURATION_MS = 15 * 60 * 1000;
    await UserModel.updateOne({ _id: userId }, [
      {
        $set: {
          loginAttempts: { $add: ['$loginAttempts', 1] },
          lockedUntil: {
            $cond: {
              if: { $gte: [{ $add: ['$loginAttempts', 1] }, MAX_ATTEMPTS] },
              then: new Date(Date.now() + LOCK_DURATION_MS),
              else: '$lockedUntil',
            },
          },
        },
      },
    ]).exec();
  },

  async resetLoginAttempts(userId: string): Promise<void> {
    await UserModel.updateOne(
      { _id: userId },
      { $set: { loginAttempts: 0, lockedUntil: null } },
    ).exec();
  },
};
