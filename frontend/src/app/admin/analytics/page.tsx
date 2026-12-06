'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { AdminLayout } from '@/layouts/AdminLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { Select } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { DataTable, TableColumn } from '@/components/ui/DataTable';
import { EmptyState, LoadingState } from '@/components/ui/EmptyState';
import { apiRequest } from '@/services/apiClient';

interface QuestionAnalyticRow {
  questionId: string;
  questionCode: string;
  questionText: string;
  category?: string;
  difficulty?: string;
  delivered: number;
  correct: number;
  incorrect: number;
  skipped: number;
  accuracyPercentage: number;
  skipPercentage: number;
  avgTimeSeconds: number;
}

interface QuestionDetail {
  question: {
    questionCode: string;
    questionText: string;
    correctAnswer: string;
    options: Array<{ key: string; text: string }>;
  };
  metrics: {
    delivered: number;
    correct: number;
    incorrect: number;
    skipped: number;
    accuracyPercentage: number;
    avgTimeSeconds: number;
  };
  optionDistribution: Array<{ option: string; count: number }>;
}

export default function AdminAnalyticsPage() {
  const [rows, setRows] = useState<QuestionAnalyticRow[]>([]);
  const [exams, setExams] = useState<Array<{ _id: string; title: string }>>([]);
  const [examId, setExamId] = useState('all');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<QuestionDetail | null>(null);

  useEffect(() => {
    apiRequest<Array<{ _id: string; title: string }>>('/admin/exams?limit=100')
      .then((res) => setExams(res.data || []))
      .catch(() => undefined);
  }, []);

  const loadAnalytics = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (examId !== 'all') params.set('examId', examId);

    apiRequest<QuestionAnalyticRow[]>(`/admin/analytics/questions?${params.toString()}`)
      .then((res) => setRows(res.data || []))
      .finally(() => setLoading(false));
  }, [examId]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const openQuestionDetail = async (questionId: string) => {
    const res = await apiRequest<QuestionDetail>(`/admin/analytics/questions/${questionId}`);
    setDetail(res.data);
  };

  const columns: TableColumn<QuestionAnalyticRow>[] = [
    { key: 'code', header: 'Code', render: (q) => <code>{q.questionCode}</code> },
    {
      key: 'text',
      header: 'Question',
      render: (q) => (
        <button
          type="button"
          onClick={() => openQuestionDetail(q.questionId)}
          style={{
            background: 'transparent',
            border: 'none',
            padding: 0,
            textAlign: 'left',
            color: '#2563eb',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {q.questionText.slice(0, 80)}{q.questionText.length > 80 ? '...' : ''}
        </button>
      ),
    },
    { key: 'category', header: 'Category', render: (q) => q.category || '-' },
    { key: 'delivered', header: 'Delivered', render: (q) => q.delivered },
    { key: 'correct', header: 'Correct', render: (q) => q.correct },
    { key: 'incorrect', header: 'Incorrect', render: (q) => q.incorrect },
    { key: 'skipped', header: 'Skipped', render: (q) => `${q.skipped} (${q.skipPercentage}%)` },
    {
      key: 'accuracy',
      header: 'Accuracy',
      render: (q) => (
        <StatusBadge
          label={`${q.accuracyPercentage}%`}
          tone={q.accuracyPercentage < 40 ? 'danger' : q.accuracyPercentage >= 75 ? 'success' : 'warning'}
        />
      ),
    },
    { key: 'time', header: 'Avg Time', render: (q) => `${q.avgTimeSeconds}s` },
  ];

  const lowAccuracyCount = rows.filter((r) => r.accuracyPercentage < 40).length;
  const highSkipCount = rows.filter((r) => r.skipPercentage > 25).length;

  return (
    <AdminLayout
      title="Question Performance Analytics"
      subtitle="Identify difficult questions, easy questions, and frequently skipped items"
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14, marginBottom: 18 }}>
        <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Questions Evaluated</div><strong style={{ fontSize: '1.4rem' }}>{rows.length}</strong></Card>
        <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Low Accuracy (&lt;40%)</div><strong style={{ fontSize: '1.4rem', color: '#b91c1c' }}>{lowAccuracyCount}</strong></Card>
        <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Frequently Skipped (&gt;25%)</div><strong style={{ fontSize: '1.4rem', color: '#b45309' }}>{highSkipCount}</strong></Card>
      </div>

      <Card padding="sm" className="">
        <div style={{ maxWidth: 360 }}>
          <Select
            label="Filter by Examination"
            value={examId}
            onChange={(e) => setExamId(e.target.value)}
            options={[
              { value: 'all', label: 'All Examinations' },
              ...exams.map((ex) => ({ value: ex._id, label: ex.title })),
            ]}
          />
        </div>
      </Card>

      <div style={{ marginTop: 18 }}>
        {loading ? (
          <LoadingState message="Analyzing question performance..." />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No Question Performance Data Yet"
            description="Performance metrics appear here once students complete examinations."
            icon={<BarChart3 size={28} />}
          />
        ) : (
          <Card padding="sm">
            <CardHeader
              title="Question-Level Accuracy Breakdown"
              subtitle="Sorted from lowest accuracy to highest. Click any question to inspect option distribution."
            />
            <DataTable columns={columns} rows={rows} rowKey={(r) => r.questionId} />
          </Card>
        )}
      </div>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Question Analytics — ${detail.question.questionCode}` : ''}
        size="lg"
        footer={<Button variant="outline" onClick={() => setDetail(null)}>Close</Button>}
      >
        {detail && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ margin: 0, fontWeight: 600 }}>{detail.question.questionText}</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
              <div><small>Delivered</small><div><strong>{detail.metrics.delivered}</strong></div></div>
              <div><small>Correct</small><div><strong>{detail.metrics.correct}</strong></div></div>
              <div><small>Accuracy</small><div><strong>{detail.metrics.accuracyPercentage}%</strong></div></div>
              <div><small>Avg Time</small><div><strong>{detail.metrics.avgTimeSeconds}s</strong></div></div>
            </div>
            <div>
              <strong>Candidate Answer Distribution:</strong>
              <ul style={{ marginTop: 8 }}>
                {detail.optionDistribution.map((item) => (
                  <li key={item.option}>
                    Option <strong>{item.option}</strong>
                    {item.option === detail.question.correctAnswer ? ' (Correct Answer)' : ''}: {item.count} responses
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
