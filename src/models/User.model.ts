import type { Model } from 'mongoose';
import { Schema, model } from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import type { IUser, UserDocument } from '../types/index.js';

/**
 * User Schema
 * - email: unique, lowercase (đảm bảo đăng nhập không phân biệt hoa/thường).
 * - password: hash bằng bcrypt trước khi lưu (pre-save hook).
 * - method comparePassword để service gọi mà không cần biết chi tiết bcrypt.
 *
 * toJSON transform: loại bỏ password, đổi `_id` -> `id` để khớp contract frontend.
 */
const userSchema = new Schema<IUser, Model<IUser>>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
      // `select: false` để mặc định query không trả password — tránh leak.
      select: false,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },
    // Roster thành viên hay đi cùng — chọn nhanh khi chia tiền taxi / đi chợ.
    members: {
      type: [String],
      default: [],
    },
    // Số tiền đã "gạt nợ" cho từng thành viên (đánh dấu đã thanh toán).
    settlements: {
      type: [
        new Schema(
          {
            name: { type: String, required: true },
            amount: { type: Number, default: 0, min: 0 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    loginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
  },
  {
    timestamps: true, // tự động thêm createdAt, updatedAt
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform: (_doc, ret) => {
        // Ép `ret` về record để gán/xóa field tự do (Mongoose typings chặt,
        // không cho delete field bắt buộc). Đây là cách chuẩn khi customize toJSON.
        const r = ret as unknown as Record<string, unknown>;
        r.id = String(r._id);
        delete r._id;
        delete r.__v;
        delete r.password; // double-safety, dù đã select:false
        delete r.loginAttempts;
        delete r.lockedUntil;
        return r;
      },
    },
  },
);

/**
 * Hash password trước khi save. Chỉ hash khi field bị thay đổi (isModified)
 * để tránh hash lại khi update các field khác.
 */
userSchema.pre('save', async function (this: UserDocument, next) {
  if (!this.isModified('password')) return next();
  try {
    const salt = await bcrypt.genSalt(env.BCRYPT_SALT_ROUNDS);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err) {
    next(err as Error);
  }
});

/**
 * So sánh password plain-text với hash đã lưu. Dùng cho login.
 */
userSchema.methods.comparePassword = async function (
  this: UserDocument,
  candidate: string,
): Promise<boolean> {
  // Nếu password chưa được select, phải query lại để có field này.
  if (!this.password) return false;
  return bcrypt.compare(candidate, this.password);
};

export const UserModel = model<IUser, Model<IUser>>('User', userSchema);
