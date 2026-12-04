import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
  phone: string;
  name: string;
  balance: number;
  role: 'CALLER' | 'LISTENER';
  token?: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema: Schema = new Schema(
  {
    phone: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    balance: { type: Number, required: true, default: 0, min: 0 },
    role: { type: String, enum: ['CALLER', 'LISTENER'], default: 'CALLER' },
    token: { type: String }
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', UserSchema);
