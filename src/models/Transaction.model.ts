import type { Model } from 'mongoose';
import { Schema, model } from 'mongoose';
import type { ITransaction, Category } from '../types/index.js';

/**
 * Transaction Schema
 * - userId: ref tới User, đánh index để query theo user nhanh.
 * - amount: số nguyên dương (đơn vị VNĐ).
 * - category: enum 'taxi' | 'market' (đúng yêu cầu).
 * - date: ngày phát sinh chi tiêu (khác createdAt — date do user chọn).
 *
 * Index kép (userId + date) tối ưu cho query "lấy chi tiêu của user X trong
 * khoảng thời gian Y", là query phổ biến nhất của app.
 */
const transactionSchema = new Schema<ITransaction, Model<ITransaction>>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Số tiền phải là số nguyên',
      },
    },
    category: {
      type: String,
      enum: ['taxi', 'market'] satisfies Category[],
      required: true,
      index: true,
    },
    date: {
      type: Date,
      required: true,
      index: true,
    },
    // Người trả tiền (tên trong roster). Optional ở DB để tương thích dữ liệu cũ.
    payer: {
      type: String,
      trim: true,
      maxlength: 50,
      default: '',
    },
    // Những người đã đi (được chia tiền). Người không đi không nằm trong danh sách.
    participants: {
      type: [String],
      default: [],
    },
    // Buổi đi — chỉ có với taxi ('sang' | 'chieu').
    session: {
      type: String,
      enum: ['sang', 'chieu'],
      required: false,
    },
    // Ghi chú — bắt buộc với sinh hoạt (validate ở schema), taxi để trống.
    note: {
      type: String,
      trim: true,
      maxlength: 255,
      default: '',
    },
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
        // date -> ISO string để frontend parse dễ (frontend expect string).
        if (r.date instanceof Date) r.date = (r.date as Date).toISOString();
        if (r.createdAt instanceof Date) r.createdAt = (r.createdAt as Date).toISOString();
        if (r.updatedAt instanceof Date) r.updatedAt = (r.updatedAt as Date).toISOString();
        return r;
      },
    },
  },
);

// Compound index: query theo user + lọc theo date (theo tháng) là phổ biến nhất.
transactionSchema.index({ userId: 1, date: -1 });
// Index cho dashboard aggregation (group by user + category + date).
transactionSchema.index({ userId: 1, category: 1, date: -1 });

export const TransactionModel = model<ITransaction, Model<ITransaction>>(
  'Transaction',
  transactionSchema,
);
