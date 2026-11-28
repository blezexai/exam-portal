import { AuditLog, AuditEntityType } from '../models/AuditLog';

export interface AuditEntryInput {
  adminId?: string;
  adminEmail: string;
  action: string;
  entityType: AuditEntityType;
  entityId?: string;
  description: string;
  previousValues?: unknown;
  newValues?: unknown;
  ipAddress?: string;
}

export async function recordAuditLog(input: AuditEntryInput): Promise<void> {
  try {
    await AuditLog.create({
      adminId: input.adminId,
      adminEmail: input.adminEmail,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      description: input.description,
      previousValues: input.previousValues,
      newValues: input.newValues,
      ipAddress: input.ipAddress,
      timestamp: new Date(),
    });
  } catch (err) {
    console.error('[AuditService] Failed to record audit log:', err);
  }
}
