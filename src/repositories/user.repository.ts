import { UserModel } from '../models/User.model.js';
import type { ISettlement, UserDocument } from '../types/index.js';

/**
 * UserRepository — lớp truy xuất dữ liệu cho User.
 * Chứa MỌI thao tác DB liên quan User. Service không bao giờ gọi Mongoose trực tiếp,
 * giúp dễ mock khi test và dễ swap DB sau này.
 *
 * Lưu ý: KHÔNG dùng `lean()` ở các hàm cần method của document (như comparePassword).
 * Khi trả về client, Express tự gọi `toJSON` transform (đã định nghĩa trong model)
 * để loại password và đổi `_id` -> `id`.
 */
export const userRepository = {
  /**
   * Tìm user theo email. `withPassword=true` để login (cần hash để so sánh).
   * Vì password có `select:false`, phải `+select('+password')`.
   * Login cũng cần đọc loginAttempts và lockedUntil.
   */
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

  /**
   * Tạo user mới. Phải dùng `new Model().save()` (không phải insertMany)
   * để middleware pre-save (hash password) được chạy.
   */
  async create(data: { name: string; email: string; password: string }): Promise<UserDocument> {
    const user = new UserModel(data);
    await user.save();
    return user;
  },

  /** Lấy roster thành viên của user (mảng tên). */
  async getMembers(userId: string): Promise<string[]> {
    const user = await UserModel.findById(userId).select('members').lean().exec();
    return user?.members ?? [];
  },

  /** Ghi đè toàn bộ roster thành viên, trả về mảng mới đã lưu. */
  async updateMembers(userId: string, members: string[]): Promise<string[]> {
    const user = await UserModel.findByIdAndUpdate(
      userId,
      { $set: { members } },
      { new: true, select: 'members' },
    ).exec();
    return user?.members ?? [];
  },

  /** Lấy danh sách "đã thanh toán" của user. */
  async getSettlements(userId: string): Promise<ISettlement[]> {
    const user = await UserModel.findById(userId).select('settlements').lean().exec();
    return (user?.settlements as ISettlement[] | undefined) ?? [];
  },

  /**
   * Đặt số tiền đã thanh toán cho 1 thành viên (upsert theo tên).
   * amount = 0 nghĩa là bỏ đánh dấu đã trả.
   */
  async setSettlement(userId: string, name: string, amount: number): Promise<void> {
    const updated = await UserModel.updateOne(
      { _id: userId, 'settlements.name': name },
      { $set: { 'settlements.$.amount': amount } },
    ).exec();
    if (updated.matchedCount === 0) {
      await UserModel.updateOne(
        { _id: userId },
        { $push: { settlements: { name, amount } } },
      ).exec();
    }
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
