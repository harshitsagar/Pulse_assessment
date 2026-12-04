import mongoose, { Schema, Document } from 'mongoose';

export interface ICall extends Document {
  callerId: mongoose.Types.ObjectId;
  listenerId: mongoose.Types.ObjectId;
  status: 'CONNECTED' | 'ENDED' | 'ENDED_ZERO_BALANCE';
  startedAt: Date;
  endedAt?: Date;
  billedMinutes: number;
  ratePerMinute: number;
  lastHeartbeatAt: Date;
}

const CallSchema: Schema = new Schema(
  {
    callerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    listenerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['CONNECTED', 'ENDED', 'ENDED_ZERO_BALANCE'],
      default: 'CONNECTED'
    },
    startedAt: { type: Date, required: true, default: Date.now },
    endedAt: { type: Date },
    billedMinutes: { type: Number, required: true, default: 1 },
    ratePerMinute: { type: Number, required: true, default: 1 },
    lastHeartbeatAt: { type: Date, required: true, default: Date.now }
  },
  { timestamps: true }
);

export const Call = mongoose.model<ICall>('Call', CallSchema);
