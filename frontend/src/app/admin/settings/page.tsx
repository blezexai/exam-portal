'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Save } from 'lucide-react';
import { AdminLayout } from '@/layouts/AdminLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/EmptyState';
import { apiRequest, ApiError } from '@/services/apiClient';
import { useToast } from '@/hooks/useToast';
import { GradeThreshold } from '@/types';

interface SystemSettingsPayload {
  gradingScale: GradeThreshold[];
  examDefaults: {
    durationMinutes: number;
    passingPercentage: number;
    maxAttempts: number;
    negativeMarkingEnabled: boolean;
    negativeMarksPerQuestion: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    allowReview: boolean;
    allowBackNavigation: boolean;
    autoSubmitOnExpiry: boolean;
    resultVisibility: 'immediate' | 'delayed';
    showScoreAndGrade: boolean;
  };
  security: {
    requireStudentLogin: boolean;
    allowPublicRegistration: boolean;
    enforceSingleActiveAttempt: boolean;
  };
  resultFeatures: {
    allowPdfDownload: boolean;
    allowEmailResult: boolean;
    allowVerificationShare: boolean;
  };
}

export default function AdminSettingsPage() {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<SystemSettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<SystemSettingsPayload>('/admin/settings')
      .then((res) => setSettings(res.data))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await apiRequest<SystemSettingsPayload>('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(res.data);
      showToast('System & grading settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateTier = (idx: number, patch: Partial<GradeThreshold>) => {
    if (!settings) return;
    const next = settings.gradingScale.map((t, i) => (i === idx ? { ...t, ...patch } : t));
    setSettings({ ...settings, gradingScale: next });
  };

  const addTier = () => {
    if (!settings) return;
    setSettings({
      ...settings,
      gradingScale: [
        ...settings.gradingScale,
        {
          name: 'New Grade',
          minPercentage: 0,
          maxPercentage: 0,
          description: '',
          color: '#2563eb',
          isPassing: true,
        },
      ],
    });
  };

  const removeTier = (idx: number) => {
    if (!settings || settings.gradingScale.length <= 1) return;
    setSettings({
      ...settings,
      gradingScale: settings.gradingScale.filter((_, i) => i !== idx),
    });
  };

  return (
    <AdminLayout
      title="Settings & Grading Configuration"
      subtitle="Configure percentage-based grade thresholds, examination defaults, and result options"
    >
      {loading || !settings ? (
        <LoadingState message="Loading settings..." />
      ) : (
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Card>
            <CardHeader
              title="Grading Scale (Percentage Based)"
              subtitle="Ranges must span 0% to 100% without overlaps or gaps (e.g., 0–37.49, 37.5–49.99, ..., 90–100)."
              actions={
                <Button type="button" variant="outline" size="sm" onClick={addTier} leftIcon={<Plus size={15} />}>
                  Add Grade
                </Button>
              }
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {settings.gradingScale.map((tier, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                    gap: 10,
                    alignItems: 'end',
                    padding: 12,
                    borderRadius: 10,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <Input
                    label="Grade Name"
                    value={tier.name}
                    onChange={(e) => updateTier(idx, { name: e.target.value })}
                  />
                  <Input
                    label="Min %"
                    type="number"
                    step="0.01"
                    value={tier.minPercentage}
                    onChange={(e) => updateTier(idx, { minPercentage: Number(e.target.value) })}
                  />
                  <Input
                    label="Max %"
                    type="number"
                    step="0.01"
                    value={tier.maxPercentage}
                    onChange={(e) => updateTier(idx, { maxPercentage: Number(e.target.value) })}
                  />
                  <Input
                    label="Description"
                    value={tier.description}
                    onChange={(e) => updateTier(idx, { description: e.target.value })}
                  />
                  <Input
                    label="Color"
                    type="color"
                    value={tier.color}
                    onChange={(e) => updateTier(idx, { color: e.target.value })}
                  />
                  <Select
                    label="Pass/Fail"
                    value={tier.isPassing ? 'pass' : 'fail'}
                    onChange={(e) => updateTier(idx, { isPassing: e.target.value === 'pass' })}
                    options={[
                      { value: 'pass', label: 'Passing' },
                      { value: 'fail', label: 'Fail' },
                    ]}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => removeTier(idx)}
                    disabled={settings.gradingScale.length <= 1}
                    title="Remove grade"
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Examination Defaults & Result Features" />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <Input
                label="Default Duration (Minutes)"
                type="number"
                value={settings.examDefaults.durationMinutes}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    examDefaults: { ...settings.examDefaults, durationMinutes: Number(e.target.value) },
                  })
                }
              />
              <Input
                label="Default Passing (%)"
                type="number"
                step="0.5"
                value={settings.examDefaults.passingPercentage}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    examDefaults: { ...settings.examDefaults, passingPercentage: Number(e.target.value) },
                  })
                }
              />
              <Select
                label="Default Result Visibility"
                value={settings.examDefaults.resultVisibility}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    examDefaults: {
                      ...settings.examDefaults,
                      resultVisibility: e.target.value as 'immediate' | 'delayed',
                    },
                  })
                }
                options={[
                  { value: 'immediate', label: 'Immediate' },
                  { value: 'delayed', label: 'Delayed' },
                ]}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginTop: 18 }}>
              <label>
                <input
                  type="checkbox"
                  checked={settings.resultFeatures.allowPdfDownload}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      resultFeatures: { ...settings.resultFeatures, allowPdfDownload: e.target.checked },
                    })
                  }
                />{' '}
                Allow PDF / Print Result Summary
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={settings.resultFeatures.allowVerificationShare}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      resultFeatures: { ...settings.resultFeatures, allowVerificationShare: e.target.checked },
                    })
                  }
                />{' '}
                Allow Shareable Verification URL
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={settings.resultFeatures.allowEmailResult}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      resultFeatures: { ...settings.resultFeatures, allowEmailResult: e.target.checked },
                    })
                  }
                />{' '}
                Enable Result Email Notifications (requires SMTP env)
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={settings.security.requireStudentLogin}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      security: { ...settings.security, requireStudentLogin: e.target.checked },
                    })
                  }
                />{' '}
                Require Student Login Globally
              </label>
            </div>
          </Card>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button type="submit" size="lg" loading={saving} leftIcon={<Save size={17} />}>
              Save Configuration
            </Button>
          </div>
        </form>
      )}
    </AdminLayout>
  );
}
