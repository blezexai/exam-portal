'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  Edit,
  Copy,
  CheckCircle,
  Lock,
  Eye,
  BarChart2,
  Trash2,
} from 'lucide-react';
import { AdminLayout } from '@/layouts/AdminLayout';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { DataTable, TableColumn } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, LoadingState } from '@/components/ui/EmptyState';
import { apiRequest, ApiError } from '@/services/apiClient';
import { useDebounce } from '@/hooks/useDebounce';
import { useToast } from '@/hooks/useToast';
import { ExamStatus, PaginationMeta } from '@/types';
import { formatDateTime } from '@/utils/format';

interface ExamRow {
  _id: string;
  title: string;
  slug: string;
  description: string;
  instructions: string;
  eligibility?: string;
  category: string;
  durationMinutes: number;
  totalQuestions: number;
  totalMarks: number;
  passingMarks: number;
  maxAttempts: number;
  startDate?: string;
  endDate?: string;
  status: ExamStatus;
  attemptCount: number;
  completedCount: number;
  averagePercentage: number;
  registrationConfig: {
    requireStudentId: boolean;
    requireInstitution: boolean;
    requireLogin: boolean;
  };
  settings: {
    negativeMarkingEnabled: boolean;
    negativeMarksPerQuestion: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    allowReview: boolean;
    allowBackNavigation: boolean;
    autoSubmitOnExpiry: boolean;
    resultVisibility: 'immediate' | 'delayed';
    allowAnswerReview: boolean;
    showScoreAndGrade: boolean;
  };
  questionSelection: {
    mode: 'manual' | 'random';
    manualQuestionIds: string[];
    randomRules: {
      categories: string[];
      easyCount: number;
      mediumCount: number;
      hardCount: number;
    };
  };
}

interface PublishedQuestionOption {
  _id: string;
  questionCode: string;
  questionText: string;
  category: string;
  difficulty: string;
  marks: number;
}

const defaultExamForm = {
  title: '',
  description: '',
  instructions: 'Read each question carefully. Select the best option. Your answers autosave.',
  eligibility: '',
  category: 'General',
  durationMinutes: '60',
  totalQuestions: '10',
  totalMarks: '10',
  passingMarks: '4',
  maxAttempts: '1',
  startDate: '',
  endDate: '',
  requireStudentId: false,
  requireInstitution: false,
  requireLogin: false,
  negativeMarkingEnabled: false,
  negativeMarksPerQuestion: '0.25',
  shuffleQuestions: true,
  shuffleOptions: false,
  allowReview: true,
  allowBackNavigation: true,
  autoSubmitOnExpiry: true,
  resultVisibility: 'delayed' as 'immediate' | 'delayed',
  showScoreAndGrade: false,
  selectionMode: 'random' as 'manual' | 'random',
  manualQuestionIds: [] as string[],
  randomCategories: '',
  easyCount: '4',
  mediumCount: '4',
  hardCount: '2',
};

export default function AdminExamsPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState<ExamRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('all');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(defaultExamForm);
  const [saving, setSaving] = useState(false);
  const [publishedPool, setPublishedPool] = useState<PublishedQuestionOption[]>([]);

  const [previewData, setPreviewData] = useState<{
    exam: ExamRow;
    sampleQuestions: Array<{ _id: string; questionCode: string; questionText: string; options: Array<{ key: string; text: string }> }>;
  } | null>(null);

  const loadExams = useCallback(
    (page = 1) => {
      setLoading(true);
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (statusFilter !== 'all') params.set('status', statusFilter);

      apiRequest<ExamRow[]>(`/admin/exams?${params.toString()}`)
        .then((res) => {
          setRows(res.data || []);
          if (res.meta) setMeta(res.meta);
        })
        .catch((err) => showToast(err.message || 'Failed to load exams.', 'error'))
        .finally(() => setLoading(false));
    },
    [debouncedSearch, statusFilter, showToast]
  );

  useEffect(() => {
    loadExams(1);
  }, [loadExams]);

  const loadPublishedQuestions = () => {
    apiRequest<PublishedQuestionOption[]>('/admin/questions?status=published&limit=100')
      .then((res) => setPublishedPool(res.data || []))
      .catch(() => undefined);
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(defaultExamForm);
    loadPublishedQuestions();
    setEditorOpen(true);
  };

  const openEdit = async (exam: ExamRow) => {
    loadPublishedQuestions();
    setEditingId(exam._id);
    const fullRes = await apiRequest<
      Omit<ExamRow, 'questionSelection'> & {
        questionSelection: Omit<ExamRow['questionSelection'], 'manualQuestionIds'> & {
          manualQuestionIds: Array<string | { _id: string }>;
        };
      }
    >(`/admin/exams/${exam._id}`);
    const full = fullRes.data;
    const manualIds = (full.questionSelection?.manualQuestionIds || []).map((item) =>
      typeof item === 'string' ? item : item._id
    );

    setForm({
      title: full.title,
      description: full.description,
      instructions: full.instructions,
      eligibility: full.eligibility || '',
      category: full.category,
      durationMinutes: String(full.durationMinutes),
      totalQuestions: String(full.totalQuestions),
      totalMarks: String(full.totalMarks),
      passingMarks: String(full.passingMarks),
      maxAttempts: String(full.maxAttempts),
      startDate: full.startDate ? new Date(full.startDate).toISOString().slice(0, 16) : '',
      endDate: full.endDate ? new Date(full.endDate).toISOString().slice(0, 16) : '',
      requireStudentId: Boolean(full.registrationConfig?.requireStudentId),
      requireInstitution: Boolean(full.registrationConfig?.requireInstitution),
      requireLogin: Boolean(full.registrationConfig?.requireLogin),
      negativeMarkingEnabled: Boolean(full.settings?.negativeMarkingEnabled),
      negativeMarksPerQuestion: String(full.settings?.negativeMarksPerQuestion ?? 0),
      shuffleQuestions: full.settings?.shuffleQuestions ?? true,
      shuffleOptions: full.settings?.shuffleOptions ?? false,
      allowReview: full.settings?.allowReview ?? true,
      allowBackNavigation: full.settings?.allowBackNavigation ?? true,
      autoSubmitOnExpiry: full.settings?.autoSubmitOnExpiry ?? true,
      resultVisibility: full.settings?.resultVisibility || 'immediate',
      showScoreAndGrade: full.settings?.showScoreAndGrade ?? true,
      selectionMode: full.questionSelection?.mode || 'random',
      manualQuestionIds: manualIds,
      randomCategories: (full.questionSelection?.randomRules?.categories || []).join(', '),
      easyCount: String(full.questionSelection?.randomRules?.easyCount ?? 0),
      mediumCount: String(full.questionSelection?.randomRules?.mediumCount ?? 0),
      hardCount: String(full.questionSelection?.randomRules?.hardCount ?? 0),
    });
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      title: form.title,
      description: form.description,
      instructions: form.instructions,
      eligibility: form.eligibility,
      category: form.category,
      durationMinutes: Number(form.durationMinutes),
      totalQuestions: Number(form.totalQuestions),
      totalMarks: Number(form.totalMarks),
      passingMarks: Number(form.passingMarks),
      maxAttempts: Number(form.maxAttempts),
      startDate: form.startDate ? new Date(form.startDate).toISOString() : null,
      endDate: form.endDate ? new Date(form.endDate).toISOString() : null,
      registrationConfig: {
        requireStudentId: form.requireStudentId,
        requireInstitution: form.requireInstitution,
        requireLogin: form.requireLogin,
        customFields: [],
      },
      settings: {
        negativeMarkingEnabled: form.negativeMarkingEnabled,
        negativeMarksPerQuestion: Number(form.negativeMarksPerQuestion || 0),
        shuffleQuestions: form.shuffleQuestions,
        shuffleOptions: form.shuffleOptions,
        allowReview: form.allowReview,
        allowBackNavigation: form.allowBackNavigation,
        autoSubmitOnExpiry: form.autoSubmitOnExpiry,
        resultVisibility: form.resultVisibility,
        allowAnswerReview: false,
        showScoreAndGrade: form.showScoreAndGrade,
      },
      questionSelection: {
        mode: form.selectionMode,
        manualQuestionIds: form.manualQuestionIds,
        randomRules: {
          categories: form.randomCategories
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          easyCount: Number(form.easyCount || 0),
          mediumCount: Number(form.mediumCount || 0),
          hardCount: Number(form.hardCount || 0),
        },
      },
    };

    try {
      if (editingId) {
        await apiRequest(`/admin/exams/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Examination updated.', 'success');
      } else {
        await apiRequest('/admin/exams', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Examination created.', 'success');
      }
      setEditorOpen(false);
      loadExams(meta.page);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLifecycle = async (id: string, action: 'publish' | 'close' | 'duplicate') => {
    try {
      await apiRequest(`/admin/exams/${id}/${action}`, { method: 'POST' });
      showToast(`Examination ${action}ed.`, 'success');
      loadExams(meta.page);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Operation failed.', 'error');
    }
  };

  const handlePreview = async (id: string) => {
    try {
      const res = await apiRequest<{ exam: ExamRow; sampleQuestions: Array<{ _id: string; questionCode: string; questionText: string; options: Array<{ key: string; text: string }> }> }>(`/admin/exams/${id}/preview`);
      setPreviewData(res.data);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Preview failed.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/admin/exams/${id}`, { method: 'DELETE' });
      showToast('Examination deleted.', 'success');
      loadExams(meta.page);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Cannot delete exam.', 'error');
    }
  };

  const columns: TableColumn<ExamRow>[] = [
    {
      key: 'title',
      header: 'Examination',
      render: (e) => (
        <div>
          <Link href={`/admin/exams/${e._id}`} style={{ fontWeight: 700, color: '#2563eb' }}>
            {e.title}
          </Link>
          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
            {e.category} • {e.totalQuestions} Qs • {e.totalMarks} Marks • {e.durationMinutes}m
          </div>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (e) => <StatusBadge label={e.status} /> },
    {
      key: 'attempts',
      header: 'Participation',
      render: (e) => `${e.completedCount} / ${e.attemptCount} completed`,
    },
    {
      key: 'avg',
      header: 'Avg Score',
      render: (e) => (e.completedCount > 0 ? `${e.averagePercentage}%` : '-'),
    },
    {
      key: 'window',
      header: 'Availability',
      render: (e) =>
        e.startDate || e.endDate
          ? `${formatDateTime(e.startDate)} → ${formatDateTime(e.endDate)}`
          : 'Always open when published',
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (e) => (
        <div style={{ display: 'inline-flex', gap: 4 }}>
          <Link href={`/admin/exams/${e._id}`}>
            <Button variant="ghost" size="sm" title="Exam Analytics">
              <BarChart2 size={15} />
            </Button>
          </Link>
          <Button variant="ghost" size="sm" onClick={() => handlePreview(e._id)} title="Preview">
            <Eye size={15} />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => openEdit(e)} title="Edit">
            <Edit size={15} />
          </Button>
          {e.status !== 'published' && e.status !== 'active' ? (
            <Button variant="ghost" size="sm" onClick={() => handleLifecycle(e._id, 'publish')} title="Publish / Reopen">
              <CheckCircle size={15} />
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => handleLifecycle(e._id, 'close')} title="Close">
              <Lock size={15} />
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => handleLifecycle(e._id, 'duplicate')} title="Duplicate">
            <Copy size={15} />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => handleDelete(e._id)} title="Delete">
            <Trash2 size={15} />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <AdminLayout
      title="Examinations"
      subtitle="Create, configure, publish, and monitor online assessments"
      actions={
        <Button onClick={openCreate} leftIcon={<Plus size={16} />}>
          Create Examination
        </Button>
      }
    >
      <Card padding="sm" className="" >
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
          <Input
            placeholder="Search exams by title, slug, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'draft', label: 'Draft' },
              { value: 'scheduled', label: 'Scheduled' },
              { value: 'published', label: 'Published' },
              { value: 'closed', label: 'Closed' },
              { value: 'archived', label: 'Archived' },
            ]}
          />
        </div>
      </Card>

      <div style={{ marginTop: 18 }}>
        {loading ? (
          <LoadingState message="Loading examinations..." />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No Examinations Found"
            description="Create your first examination and link published questions from the question bank."
            action={<Button onClick={openCreate}>Create Examination</Button>}
          />
        ) : (
          <Card padding="sm">
            <DataTable columns={columns} rows={rows} rowKey={(r) => r._id} />
            <Pagination meta={meta} onPageChange={loadExams} />
          </Card>
        )}
      </div>

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? 'Edit Examination' : 'Create Examination'}
        size="xl"
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <Input
              label="Exam Title"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <Input
              label="Category"
              required
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            />
          </div>
          <Textarea
            label="Description"
            required
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <Textarea
            label="Examination Instructions"
            required
            value={form.instructions}
            onChange={(e) => setForm({ ...form, instructions: e.target.value })}
          />
          <Input
            label="Eligibility / Prerequisites (Optional)"
            value={form.eligibility}
            onChange={(e) => setForm({ ...form, eligibility: e.target.value })}
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
            <Input
              label="Duration (min)"
              type="number"
              required
              value={form.durationMinutes}
              onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
            />
            <Input
              label="Total Questions"
              type="number"
              required
              value={form.totalQuestions}
              onChange={(e) => setForm({ ...form, totalQuestions: e.target.value })}
            />
            <Input
              label="Total Marks"
              type="number"
              step="0.25"
              required
              value={form.totalMarks}
              onChange={(e) => setForm({ ...form, totalMarks: e.target.value })}
            />
            <Input
              label="Passing Marks"
              type="number"
              step="0.25"
              required
              value={form.passingMarks}
              onChange={(e) => setForm({ ...form, passingMarks: e.target.value })}
            />
            <Input
              label="Max Attempts"
              type="number"
              required
              value={form.maxAttempts}
              onChange={(e) => setForm({ ...form, maxAttempts: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <Input
              label="Start Date/Time (Optional)"
              type="datetime-local"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
            <Input
              label="End Date/Time (Optional)"
              type="datetime-local"
              value={form.endDate}
              onChange={(e) => setForm({ ...form, endDate: e.target.value })}
            />
            <Select
              label="Result Visibility"
              value={form.resultVisibility}
              onChange={(e) =>
                setForm({ ...form, resultVisibility: e.target.value as 'immediate' | 'delayed' })
              }
              options={[
                { value: 'delayed', label: 'Admin Only (Hidden from Students)' },
                { value: 'immediate', label: 'Immediate After Submission' },
              ]}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, padding: 14, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', cursor: 'pointer' }}><input type="checkbox" checked={form.negativeMarkingEnabled} onChange={(e) => setForm({ ...form, negativeMarkingEnabled: e.target.checked })} /> Enable Negative Marking</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', cursor: 'pointer' }}><input type="checkbox" checked={form.shuffleQuestions} onChange={(e) => setForm({ ...form, shuffleQuestions: e.target.checked })} /> Shuffle Questions</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', cursor: 'pointer' }}><input type="checkbox" checked={form.shuffleOptions} onChange={(e) => setForm({ ...form, shuffleOptions: e.target.checked })} /> Shuffle Options</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', cursor: 'pointer' }}><input type="checkbox" checked={form.allowReview} onChange={(e) => setForm({ ...form, allowReview: e.target.checked })} /> Allow Mark for Review</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', cursor: 'pointer' }}><input type="checkbox" checked={form.allowBackNavigation} onChange={(e) => setForm({ ...form, allowBackNavigation: e.target.checked })} /> Allow Back Navigation</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', cursor: 'pointer' }}><input type="checkbox" checked={form.autoSubmitOnExpiry} onChange={(e) => setForm({ ...form, autoSubmitOnExpiry: e.target.checked })} /> Auto-Submit on Expiry</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', cursor: 'pointer' }}><input type="checkbox" checked={form.requireStudentId} onChange={(e) => setForm({ ...form, requireStudentId: e.target.checked })} /> Require Student ID</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', cursor: 'pointer' }}><input type="checkbox" checked={form.requireInstitution} onChange={(e) => setForm({ ...form, requireInstitution: e.target.checked })} /> Require Institution</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', cursor: 'pointer' }}><input type="checkbox" checked={form.requireLogin} onChange={(e) => setForm({ ...form, requireLogin: e.target.checked })} /> Require Student Login</label>
          </div>

          {form.negativeMarkingEnabled && (
            <Input
              label="Default Negative Marks Per Incorrect Answer"
              type="number"
              step="0.25"
              value={form.negativeMarksPerQuestion}
              onChange={(e) => setForm({ ...form, negativeMarksPerQuestion: e.target.value })}
            />
          )}

          <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 14 }}>
            <Select
              label="Question Selection Mode"
              value={form.selectionMode}
              onChange={(e) => setForm({ ...form, selectionMode: e.target.value as 'manual' | 'random' })}
              options={[
                { value: 'random', label: 'Automatic Random Selection (by difficulty & category)' },
                { value: 'manual', label: 'Manually Selected Questions' },
              ]}
            />

            {form.selectionMode === 'random' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12, marginTop: 12 }}>
                <Input
                  label="Categories (comma-separated, blank = all)"
                  value={form.randomCategories}
                  onChange={(e) => setForm({ ...form, randomCategories: e.target.value })}
                />
                <Input
                  label="Easy Count"
                  type="number"
                  value={form.easyCount}
                  onChange={(e) => setForm({ ...form, easyCount: e.target.value })}
                />
                <Input
                  label="Medium Count"
                  type="number"
                  value={form.mediumCount}
                  onChange={(e) => setForm({ ...form, mediumCount: e.target.value })}
                />
                <Input
                  label="Hard Count"
                  type="number"
                  value={form.hardCount}
                  onChange={(e) => setForm({ ...form, hardCount: e.target.value })}
                />
              </div>
            ) : (
              <div style={{ marginTop: 12, maxHeight: 220, overflowY: 'auto', border: '1px solid #cbd5e1', borderRadius: 8, padding: 10 }}>
                <div style={{ fontSize: '0.8125rem', fontWeight: 600, marginBottom: 8 }}>
                  Select Published Questions ({form.manualQuestionIds.length} selected)
                </div>
                {publishedPool.map((q) => {
                  const checked = form.manualQuestionIds.includes(q._id);
                  return (
                    <label key={q._id} style={{ display: 'flex', gap: 8, padding: '4px 0', fontSize: '0.875rem' }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setForm((prev) => ({
                            ...prev,
                            manualQuestionIds: checked
                              ? prev.manualQuestionIds.filter((id) => id !== q._id)
                              : [...prev.manualQuestionIds, q._id],
                          }))
                        }
                      />
                      <span>
                        <strong>{q.questionCode}</strong> ({q.difficulty}, {q.category}): {q.questionText.slice(0, 80)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button variant="outline" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingId ? 'Save Changes' : 'Create Examination'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(previewData)}
        onClose={() => setPreviewData(null)}
        title={previewData ? `Student Experience Preview — ${previewData.exam.title}` : ''}
        size="lg"
      >
        {previewData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ margin: 0, color: '#475569' }}>{previewData.exam.description}</p>
            <div style={{ fontSize: '0.875rem', fontWeight: 700 }}>
              Sample Questions ({previewData.sampleQuestions.length}):
            </div>
            {previewData.sampleQuestions.slice(0, 5).map((q, idx) => (
              <div key={q._id} style={{ padding: 12, borderRadius: 8, border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 600, marginBottom: 6 }}>
                  Q{idx + 1}. {q.questionText}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: '0.875rem' }}>
                  {q.options.map((o) => (
                    <div key={o.key}>{o.key}. {o.text}</div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
