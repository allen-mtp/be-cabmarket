import type { Model } from 'mongoose';
import { Schema, model } from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import type { IUser, UserDocument } from '../types/index.js';

/**
 * User Schema
 * - email: unique, lowercase (đăng nhập không phân biệt hoa/thường).
 * - password: hash bằng bcrypt trước lưu (pre-save hook).
 * - method comparePassword để service gọi không cần biết chi tiết bcrypt.
 *
 * Members và Settlements đã được chuyển sang collection riêng (Member, Settlement).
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
      select: false,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },
    loginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform: (_doc, ret) => {
        const r = ret as unknown as Record<string, unknown>;
        r.id = String(r._id);
        delete r._id;
        delete r.__v;
        delete r.password;
        delete r.loginAttempts;
        delete r.lockedUntil;
        return r;
      },
    },
  },
);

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

userSchema.methods.comparePassword = async function (
  this: UserDocument,
  candidate: string,
): Promise<boolean> {
  if (!this.password) return false;
  return bcrypt.compare(candidate, this.password);
};

export const UserModel = model<IUser, Model<IUser>>('User', userSchema);
