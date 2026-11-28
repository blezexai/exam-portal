import { SystemSettings, ISystemSettings, DEFAULT_GRADING_SCALE } from '../models/SystemSettings';
import { validateGradingScale } from './gradingService';
import { recordAuditLog } from './auditService';

export async function getSystemSettings(): Promise<ISystemSettings> {
  let settings = await SystemSettings.findOne({ key: 'global' });
  if (!settings) {
    settings = await SystemSettings.create({
      key: 'global',
      gradingScale: DEFAULT_GRADING_SCALE,
    });
  }
  return settings;
}

export async function updateSystemSettings(
  updates: Partial<{
    gradingScale: ISystemSettings['gradingScale'];
    examDefaults: Partial<ISystemSettings['examDefaults']>;
    security: Partial<ISystemSettings['security']>;
    resultFeatures: Partial<ISystemSettings['resultFeatures']>;
    emailConfig: Partial<ISystemSettings['emailConfig']>;
  }>,
  admin: { id: string; email: string },
  ipAddress?: string
): Promise<ISystemSettings> {
  const settings = await getSystemSettings();
  const previous = settings.toObject();

  if (updates.gradingScale) {
    settings.gradingScale = validateGradingScale(updates.gradingScale);
  }
  if (updates.examDefaults) {
    settings.examDefaults = { ...settings.examDefaults, ...updates.examDefaults };
  }
  if (updates.security) {
    settings.security = { ...settings.security, ...updates.security };
  }
  if (updates.resultFeatures) {
    settings.resultFeatures = { ...settings.resultFeatures, ...updates.resultFeatures };
  }
  if (updates.emailConfig) {
    settings.emailConfig = { ...settings.emailConfig, ...updates.emailConfig };
  }

  await settings.save();

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'SETTINGS_UPDATED',
    entityType: 'settings',
    entityId: String(settings._id),
    description: 'Updated global system & grading settings',
    previousValues: previous,
    newValues: settings.toObject(),
    ipAddress,
  });

  return settings;
}
