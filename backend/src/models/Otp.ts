import mongoose, { Schema, Document } from 'mongoose';

export interface IOtp extends Document {
  phone: string;
  code: string;
  expiresAt: Date;
}

const OtpSchema: Schema = new Schema({
  phone: { type: String, required: true, index: true },
  code: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 300 } // Auto-delete after 5 mins
});

export const Otp = mongoose.model<IOtp>('Otp', OtpSchema);
