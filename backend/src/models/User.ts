import mongoose, { Document, Schema } from 'mongoose';
import { UserRole, UserStatus } from '../types';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash?: string;
  role: UserRole;
  phone: string;
  studentIdCode?: string;
  institution?: string;
  extraFields?: Record<string, string>;
  status: UserStatus;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 160 },
    passwordHash: { type: String, select: false },
    role: { type: String, enum: ['admin', 'student'], default: 'student', index: true },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    studentIdCode: { type: String, trim: true, maxlength: 60, index: true },
    institution: { type: String, trim: true, maxlength: 160 },
    extraFields: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ['active', 'inactive', 'suspended'], default: 'active', index: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

UserSchema.index({ role: 1, createdAt: -1 });
UserSchema.index({ name: 'text', email: 'text', studentIdCode: 'text' });

export const User = mongoose.model<IUser>('User', UserSchema);
