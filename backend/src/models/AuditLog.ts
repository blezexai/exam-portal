import mongoose, { Document, Schema } from 'mongoose';

export type AuditEntityType = 'user' | 'exam' | 'question' | 'student' | 'result' | 'settings' | 'export' | 'auth';

export interface IAuditLog extends Document {
  adminId?: mongoose.Types.ObjectId;
  adminEmail: string;
  action: string;
  entityType: AuditEntityType;
  entityId?: string;
  description: string;
  previousValues?: unknown;
  newValues?: unknown;
  ipAddress?: string;
  timestamp: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    adminId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    adminEmail: { type: String, required: true, trim: true },
    action: { type: String, required: true, trim: true, index: true },
    entityType: {
      type: String,
      enum: ['user', 'exam', 'question', 'student', 'result', 'settings', 'export', 'auth'],
      required: true,
      index: true,
    },
    entityId: { type: String, index: true },
    description: { type: String, required: true, trim: true },
    previousValues: { type: Schema.Types.Mixed },
    newValues: { type: Schema.Types.Mixed },
    ipAddress: { type: String },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

AuditLogSchema.index({ timestamp: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
