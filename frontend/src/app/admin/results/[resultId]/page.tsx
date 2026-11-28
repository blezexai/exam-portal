'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Sliders } from 'lucide-react';
import { AdminLayout } from '@/layouts/AdminLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DataTable, TableColumn } from '@/components/ui/DataTable';
import { LoadingState } from '@/components/ui/EmptyState';
import { apiRequest, ApiError } from '@/services/apiClient';
import { useToast } from '@/hooks/useToast';
import { formatDateTime, formatReadableDuration } from '@/utils/format';

interface AdminResultDetail {
  _id: string;
  resultCode: string;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  totalMarks: number;
  marksObtained: number;
  percentage: number;
  grade: string;
  passed: boolean;
  timeTakenSeconds: number;
  submittedAt: string;
  studentId?: { name: string; email: string; phone?: string; studentIdCode?: string };
  examId?: { title: string; passingMarks: number };
  attemptId?: { startedAt: string; submissionType?: string };
  manualAdjustment?: {
    isAdjusted: boolean;
    previousMarks: number;
    newMarks: number;
    reason: string;
    adjustedAt: string;
  };
  questionBreakdown: Array<{
    questionId: string;
    questionCode: string;
    questionText: string;
    selectedAnswer: string | null;
    correctAnswer: string;
    isCorrect: boolean;
    isSkipped: boolean;
    marksAwarded: number;
    maxMarks: number;
  }>;
}

export default function AdminResultDetailPage() {
  const { resultId } = useParams<{ resultId: string }>();
  const { showToast } = useToast();
  const [data, setData] = useState<AdminResultDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [newMarks, setNewMarks] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const loadDetail = useCallback(() => {
    setLoading(true);
    apiRequest<AdminResultDetail>(`/admin/results/${resultId}`)
      .then((res) => {
        setData(res.data);
        setNewMarks(String(res.data.marksObtained));
      })
      .finally(() => setLoading(false));
  }, [resultId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest(`/admin/results/${resultId}`, {
        method: 'PUT',
        body: JSON.stringify({ newMarks: Number(newMarks), reason }),
      });
      showToast('Score adjusted and audit log recorded.', 'success');
      setAdjustOpen(false);
      setReason('');
      loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Score adjustment failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const breakdownCols: TableColumn<AdminResultDetail['questionBreakdown'][0]>[] = [
    { key: 'code', header: 'Code', render: (q) => <code>{q.questionCode}</code> },
    { key: 'text', header: 'Question', render: (q) => q.questionText },
    { key: 'selected', header: 'Student Answer', render: (q) => q.selectedAnswer || 'Skipped' },
    { key: 'correct', header: 'Correct Answer', render: (q) => <strong>{q.correctAnswer}</strong> },
    {
      key: 'outcome',
      header: 'Outcome',
      render: (q) =>
        q.isSkipped ? (
          <StatusBadge label="Skipped" tone="neutral" />
        ) : q.isCorrect ? (
          <StatusBadge label="Correct" tone="success" />
        ) : (
          <StatusBadge label="Incorrect" tone="danger" />
        ),
    },
    { key: 'marks', header: 'Marks', render: (q) => `${q.marksAwarded} / ${q.maxMarks}` },
  ];

  return (
    <AdminLayout
      title={data ? `Result ${data.resultCode}` : 'Result Details'}
      subtitle={data?.examId?.title}
      actions={
        <Button onClick={() => setAdjustOpen(true)} leftIcon={<Sliders size={16} />}>
          Manual Score Adjustment
        </Button>
      }
    >
      <div style={{ marginBottom: 14 }}>
        <Link href="/admin/results" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: '0.875rem' }}>
          <ArrowLeft size={15} /> Back to Results
        </Link>
      </div>

      {loading || !data ? (
        <LoadingState message="Loading result details..." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 14 }}>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Score</div><strong style={{ fontSize: '1.35rem' }}>{data.marksObtained} / {data.totalMarks}</strong></Card>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Percentage</div><strong style={{ fontSize: '1.35rem' }}>{data.percentage}%</strong></Card>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Grade</div><strong style={{ fontSize: '1.35rem' }}>{data.grade}</strong></Card>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Status</div><StatusBadge label={data.passed ? 'Passed' : 'Failed'} /></Card>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Time Taken</div><strong>{formatReadableDuration(data.timeTakenSeconds)}</strong></Card>
          </div>

          {data.manualAdjustment?.isAdjusted && (
            <Card padding="sm">
              <div style={{ fontSize: '0.875rem', color: '#6d28d9' }}>
                <strong>Manually Adjusted:</strong> {data.manualAdjustment.previousMarks} →{' '}
                {data.manualAdjustment.newMarks} marks on{' '}
                {formatDateTime(data.manualAdjustment.adjustedAt)}. Reason:{' '}
                {data.manualAdjustment.reason}
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="Candidate & Attempt Information" />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              <div><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Student</div><strong>{data.studentId?.name} ({data.studentId?.email})</strong></div>
              <div><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Start Time</div><strong>{formatDateTime(data.attemptId?.startedAt)}</strong></div>
              <div><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Submission Time</div><strong>{formatDateTime(data.submittedAt)}</strong></div>
              <div><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Breakdown</div><strong>{data.correctCount} Correct / {data.incorrectCount} Wrong / {data.unansweredCount} Skipped</strong></div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Question-Wise Breakdown" subtitle="Admin inspection view including answer key comparison" />
            <DataTable
              columns={breakdownCols}
              rows={data.questionBreakdown}
              rowKey={(q) => q.questionId}
            />
          </Card>
        </div>
      )}

      <Modal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title="Manual Score Adjustment"
        subtitle="Percentage, grade, and pass/fail will recalculate automatically. An audit trail entry will be recorded."
      >
        <form onSubmit={handleAdjust} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Input
            label={`New Marks (0 to ${data?.totalMarks ?? 100})`}
            type="number"
            step="0.25"
            required
            value={newMarks}
            onChange={(e) => setNewMarks(e.target.value)}
          />
          <Textarea
            label="Reason for Score Adjustment (Required)"
            required
            placeholder="Explain why this score is being manually modified..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button variant="outline" onClick={() => setAdjustOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Adjustment</Button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
