import type { Model } from 'mongoose';
import { Schema, model } from 'mongoose';
import type { Types } from 'mongoose';

export interface ISettlementDoc {
  userId: Types.ObjectId;
  name: string;
  amount: number;
  createdAt: Date;
  updatedAt: Date;
}

export type SettlementDocument = ISettlementDoc & Document;

const settlementSchema = new Schema<ISettlementDoc, Model<ISettlementDoc>>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    amount: { type: Number, default: 0, min: 0 },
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
        return r;
      },
    },
  },
);

settlementSchema.index({ userId: 1, name: 1 }, { unique: true });

export const SettlementModel = model<ISettlementDoc, Model<ISettlementDoc>>(
  'Settlement',
  settlementSchema,
);