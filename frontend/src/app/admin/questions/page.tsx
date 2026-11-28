'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Upload,
  Download,
  Edit,
  Eye,
  Archive,
  CheckCircle,
  Trash2,
  XCircle,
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
import { apiDownloadFile, apiRequest, ApiError } from '@/services/apiClient';
import { useDebounce } from '@/hooks/useDebounce';
import { useToast } from '@/hooks/useToast';
import { OptionKey, PaginationMeta, QuestionDifficulty, QuestionStatus } from '@/types';
import styles from './QuestionBank.module.scss';

interface QuestionRow {
  _id: string;
  questionCode: string;
  questionText: string;
  options: Array<{ key: OptionKey; text: string }>;
  correctAnswer: OptionKey;
  marks: number;
  negativeMarks: number;
  category: string;
  difficulty: QuestionDifficulty;
  explanation?: string;
  imageUrl?: string;
  tags: string[];
  status: QuestionStatus;
  createdAt: string;
}

const emptyForm = {
  questionText: '',
  optionA: '',
  optionB: '',
  optionC: '',
  optionD: '',
  correctAnswer: 'A' as OptionKey,
  marks: '1',
  negativeMarks: '0',
  category: 'General',
  difficulty: 'medium' as QuestionDifficulty,
  explanation: '',
  imageUrl: '',
  tags: '',
  status: 'draft' as QuestionStatus,
};

export default function QuestionBankPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState<QuestionRow[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const [previewItem, setPreviewItem] = useState<QuestionRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);

  const loadQuestions = useCallback(
    (page = 1) => {
      setLoading(true);
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        sortBy,
        sortOrder: 'desc',
      });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (difficultyFilter !== 'all') params.set('difficulty', difficultyFilter);

      apiRequest<QuestionRow[]>(`/admin/questions?${params.toString()}`)
        .then((res) => {
          setRows(res.data || []);
          if (res.categories) setCategories(res.categories);
          if (res.meta) setMeta(res.meta);
          setSelectedIds([]);
        })
        .catch((err) => showToast(err.message || 'Failed to load questions.', 'error'))
        .finally(() => setLoading(false));
    },
    [debouncedSearch, statusFilter, categoryFilter, difficultyFilter, sortBy, showToast]
  );

  useEffect(() => {
    loadQuestions(1);
  }, [loadQuestions]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setEditorOpen(true);
  };

  const openEdit = (q: QuestionRow) => {
    const optMap = new Map(q.options.map((o) => [o.key, o.text]));
    setEditingId(q._id);
    setForm({
      questionText: q.questionText,
      optionA: optMap.get('A') || '',
      optionB: optMap.get('B') || '',
      optionC: optMap.get('C') || '',
      optionD: optMap.get('D') || '',
      correctAnswer: q.correctAnswer,
      marks: String(q.marks),
      negativeMarks: String(q.negativeMarks || 0),
      category: q.category,
      difficulty: q.difficulty,
      explanation: q.explanation || '',
      imageUrl: q.imageUrl || '',
      tags: (q.tags || []).join(', '),
      status: q.status,
    });
    setEditorOpen(true);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      questionText: form.questionText,
      options: [
        { key: 'A', text: form.optionA },
        { key: 'B', text: form.optionB },
        { key: 'C', text: form.optionC },
        { key: 'D', text: form.optionD },
      ],
      correctAnswer: form.correctAnswer,
      marks: Number(form.marks),
      negativeMarks: Number(form.negativeMarks || 0),
      category: form.category,
      difficulty: form.difficulty,
      explanation: form.explanation,
      imageUrl: form.imageUrl,
      tags: form.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      status: form.status,
    };

    try {
      if (editingId) {
        await apiRequest(`/admin/questions/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Question updated.', 'success');
      } else {
        const res = await apiRequest('/admin/questions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Question created.', 'success');
        if (res.warning) {
          showToast(res.warning, 'warning');
        }
      }
      setEditorOpen(false);
      loadQuestions(meta.page);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusAction = async (id: string, action: 'publish' | 'unpublish' | 'archive') => {
    try {
      await apiRequest(`/admin/questions/${id}/${action}`, { method: 'POST' });
      showToast(`Question ${action}ed.`, 'success');
      loadQuestions(meta.page);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Action failed.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/admin/questions/${id}`, { method: 'DELETE' });
      showToast('Question deleted.', 'success');
      loadQuestions(meta.page);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Cannot delete question.', 'error');
    }
  };

  const handleBulkAction = async (action: 'publish' | 'unpublish' | 'archive') => {
    if (selectedIds.length === 0) return;
    try {
      await apiRequest('/admin/questions/bulk', {
        method: 'POST',
        body: JSON.stringify({ questionIds: selectedIds, action }),
      });
      showToast(`Bulk ${action} completed.`, 'success');
      loadQuestions(meta.page);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Bulk action failed.', 'error');
    }
  };

  const handleImport = async () => {
    if (!importFile) return;
    setImporting(true);
    try {
      const arrayBuf = await importFile.arrayBuffer();
      const base64 = btoa(
        new Uint8Array(arrayBuf).reduce((acc, byte) => acc + String.fromCharCode(byte), '')
      );
      const res = await apiRequest<{ importedCount: number; errors: Array<{ row: number; message: string }> }>(
        '/admin/questions/import',
        {
          method: 'POST',
          body: JSON.stringify({ fileBase64: base64, filename: importFile.name }),
        }
      );
      showToast(
        `Imported ${res.data.importedCount} questions (${res.data.errors.length} row errors).`,
        'success'
      );
      setImportOpen(false);
      setImportFile(null);
      loadQuestions(1);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Import failed.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const columns: TableColumn<QuestionRow>[] = [
    {
      key: 'select',
      header: 'Select',
      render: (q) => (
        <input
          type="checkbox"
          checked={selectedIds.includes(q._id)}
          onChange={() => toggleSelect(q._id)}
          aria-label={`Select question ${q.questionCode}`}
        />
      ),
    },
    { key: 'code', header: 'Code', render: (q) => <code>{q.questionCode}</code> },
    {
      key: 'text',
      header: 'Question',
      render: (q) => (
        <div className={styles.qTextCell}>
          <strong>{q.questionText.slice(0, 90)}{q.questionText.length > 90 ? '...' : ''}</strong>
          <span className={styles.subText}>Correct: {q.correctAnswer} • {q.marks} mark(s)</span>
        </div>
      ),
    },
    { key: 'category', header: 'Category', render: (q) => q.category },
    { key: 'difficulty', header: 'Difficulty', render: (q) => <StatusBadge label={q.difficulty} /> },
    { key: 'status', header: 'Status', render: (q) => <StatusBadge label={q.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (q) => (
        <div className={styles.actionGroup}>
          <Button variant="ghost" size="sm" onClick={() => setPreviewItem(q)} title="Preview">
            <Eye size={15} />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => openEdit(q)} title="Edit">
            <Edit size={15} />
          </Button>
          {q.status !== 'published' ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleStatusAction(q._id, 'publish')}
              title="Publish"
            >
              <CheckCircle size={15} />
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleStatusAction(q._id, 'unpublish')}
              title="Unpublish"
            >
              <XCircle size={15} />
            </Button>
          )}
          {q.status !== 'archived' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleStatusAction(q._id, 'archive')}
              title="Archive"
            >
              <Archive size={15} />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleDelete(q._id)}
            title="Delete"
          >
            <Trash2 size={15} />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <AdminLayout
      title="Question Bank"
      subtitle="Create, review, import, and manage dynamic MCQ questions"
      actions={
        <>
          <Button variant="outline" onClick={() => setImportOpen(true)} leftIcon={<Upload size={16} />}>
            Import CSV/Excel
          </Button>
          <Button
            variant="outline"
            onClick={() => apiDownloadFile('/admin/questions/export?format=xlsx', 'questions.xlsx')}
            leftIcon={<Download size={16} />}
          >
            Export Excel
          </Button>
          <Button onClick={openCreate} leftIcon={<Plus size={16} />}>
            Create Question
          </Button>
        </>
      }
    >
      <Card padding="sm" className={styles.toolbarCard}>
        <div className={styles.filters}>
          <Input
            placeholder="Search question text, code, or tags..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'published', label: 'Published' },
              { value: 'draft', label: 'Draft' },
              { value: 'archived', label: 'Archived' },
            ]}
          />
          <Select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Categories' },
              ...categories.map((c) => ({ value: c, label: c })),
            ]}
          />
          <Select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Difficulties' },
              { value: 'easy', label: 'Easy' },
              { value: 'medium', label: 'Medium' },
              { value: 'hard', label: 'Hard' },
            ]}
          />
          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            options={[
              { value: 'createdAt', label: 'Newest First' },
              { value: 'marks', label: 'By Marks' },
              { value: 'category', label: 'By Category' },
              { value: 'difficulty', label: 'By Difficulty' },
            ]}
          />
        </div>

        {selectedIds.length > 0 && (
          <div className={styles.bulkBar}>
            <span>{selectedIds.length} selected</span>
            <Button size="sm" variant="success" onClick={() => handleBulkAction('publish')}>
              Bulk Publish
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleBulkAction('unpublish')}>
              Bulk Unpublish
            </Button>
            <Button size="sm" variant="secondary" onClick={() => handleBulkAction('archive')}>
              Bulk Archive
            </Button>
          </div>
        )}
      </Card>

      {loading ? (
        <LoadingState message="Loading question bank..." />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No Questions Found"
          description="Create a new question or adjust your filters."
          action={<Button onClick={openCreate}>Create Question</Button>}
        />
      ) : (
        <Card padding="sm">
          <DataTable columns={columns} rows={rows} rowKey={(r) => r._id} />
          <Pagination meta={meta} onPageChange={loadQuestions} />
        </Card>
      )}

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? 'Edit Question' : 'Create Question'}
        size="lg"
      >
        <form id="question-form" onSubmit={handleSaveQuestion} className={styles.modalForm}>
          <Textarea
            label="Question Text"
            required
            value={form.questionText}
            onChange={(e) => setForm({ ...form, questionText: e.target.value })}
          />
          <div className={styles.twoCol}>
            <Input
              label="Option A"
              required
              value={form.optionA}
              onChange={(e) => setForm({ ...form, optionA: e.target.value })}
            />
            <Input
              label="Option B"
              required
              value={form.optionB}
              onChange={(e) => setForm({ ...form, optionB: e.target.value })}
            />
            <Input
              label="Option C"
              required
              value={form.optionC}
              onChange={(e) => setForm({ ...form, optionC: e.target.value })}
            />
            <Input
              label="Option D"
              required
              value={form.optionD}
              onChange={(e) => setForm({ ...form, optionD: e.target.value })}
            />
          </div>
          <div className={styles.threeCol}>
            <Select
              label="Correct Answer"
              value={form.correctAnswer}
              onChange={(e) => setForm({ ...form, correctAnswer: e.target.value as OptionKey })}
              options={[
                { value: 'A', label: 'Option A' },
                { value: 'B', label: 'Option B' },
                { value: 'C', label: 'Option C' },
                { value: 'D', label: 'Option D' },
              ]}
            />
            <Input
              label="Marks"
              type="number"
              step="0.25"
              required
              value={form.marks}
              onChange={(e) => setForm({ ...form, marks: e.target.value })}
            />
            <Input
              label="Negative Marks (Optional)"
              type="number"
              step="0.25"
              value={form.negativeMarks}
              onChange={(e) => setForm({ ...form, negativeMarks: e.target.value })}
            />
          </div>
          <div className={styles.threeCol}>
            <Input
              label="Category / Topic"
              required
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            />
            <Select
              label="Difficulty"
              value={form.difficulty}
              onChange={(e) => setForm({ ...form, difficulty: e.target.value as QuestionDifficulty })}
              options={[
                { value: 'easy', label: 'Easy' },
                { value: 'medium', label: 'Medium' },
                { value: 'hard', label: 'Hard' },
              ]}
            />
            <Select
              label="Status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as QuestionStatus })}
              options={[
                { value: 'draft', label: 'Draft' },
                { value: 'published', label: 'Published' },
                { value: 'archived', label: 'Archived' },
              ]}
            />
          </div>
          <Input
            label="Tags (comma-separated)"
            value={form.tags}
            onChange={(e) => setForm({ ...form, tags: e.target.value })}
          />
          <Input
            label="Question Image URL (Optional)"
            value={form.imageUrl}
            onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
          />
          <Textarea
            label="Explanation (Optional, admin review only)"
            value={form.explanation}
            onChange={(e) => setForm({ ...form, explanation: e.target.value })}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button variant="outline" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingId ? 'Save Changes' : 'Create Question'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem ? `Question Preview — ${previewItem.questionCode}` : ''}
      >
        {previewItem && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <StatusBadge label={previewItem.category} tone="info" />
              <StatusBadge label={previewItem.difficulty} />
              <StatusBadge label={previewItem.status} />
            </div>
            <p style={{ fontWeight: 600, fontSize: '1.0625rem', margin: 0 }}>{previewItem.questionText}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {previewItem.options.map((opt) => (
                <div
                  key={opt.key}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    background: opt.key === previewItem.correctAnswer ? '#ecfdf5' : '#ffffff',
                  }}
                >
                  <strong>{opt.key}.</strong> {opt.text}{' '}
                  {opt.key === previewItem.correctAnswer && (
                    <span style={{ color: '#047857', fontWeight: 700 }}>(Correct)</span>
                  )}
                </div>
              ))}
            </div>
            {previewItem.explanation && (
              <div style={{ padding: 12, background: '#f8fafc', borderRadius: 8, fontSize: '0.875rem' }}>
                <strong>Explanation:</strong> {previewItem.explanation}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Bulk Import Questions (CSV / Excel)"
        subtitle="Columns required: questionText, optionA, optionB, optionC, optionD, correctAnswer, category"
        footer={
          <>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleImport} loading={importing} disabled={!importFile}>
              Import Questions
            </Button>
          </>
        }
      >
        <input
          type="file"
          accept=".csv,.xlsx"
          onChange={(e) => setImportFile(e.target.files?.[0] || null)}
        />
      </Modal>
    </AdminLayout>
  );
}
