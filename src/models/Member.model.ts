import type { Model } from 'mongoose';
import { Schema, model } from 'mongoose';
import type { Types } from 'mongoose';

export interface IMember {
  userId: Types.ObjectId;
  names: string[];
  createdAt: Date;
  updatedAt: Date;
}

export type MemberDocument = IMember & Document;

const memberSchema = new Schema<IMember, Model<IMember>>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    names: { type: [String], default: [] },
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

export const MemberModel = model<IMember, Model<IMember>>('Member', memberSchema);