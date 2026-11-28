'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Download } from 'lucide-react';
import { AdminLayout } from '@/layouts/AdminLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DataTable, TableColumn } from '@/components/ui/DataTable';
import { LoadingState } from '@/components/ui/EmptyState';
import { ScoreDistributionBarChart, PassFailChart } from '@/components/ui/Charts';
import { apiDownloadFile, apiRequest } from '@/services/apiClient';
import { formatDateTime, formatReadableDuration } from '@/utils/format';

interface ExamAnalyticsData {
  exam: {
    _id: string;
    title: string;
    category: string;
    status: string;
    durationMinutes: number;
    totalQuestions: number;
    totalMarks: number;
    passingMarks: number;
  };
  kpis: {
    totalAttempts: number;
    completedAttempts: number;
    averageScore: number;
    passPercentage: number;
  };
  charts: {
    scoreDistribution: Array<{ range: string; count: number }>;
    passVsFail: { passed: number; failed: number };
  };
  participants: Array<{
    _id: string;
    resultCode: string;
    marksObtained: number;
    totalMarks: number;
    percentage: number;
    grade: string;
    passed: boolean;
    timeTakenSeconds: number;
    submittedAt: string;
    studentId?: { name: string; email: string };
  }>;
}

export default function AdminExamDetailPage() {
  const { examId } = useParams<{ examId: string }>();
  const [data, setData] = useState<ExamAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<ExamAnalyticsData>(`/admin/analytics/exams/${examId}`)
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, [examId]);

  const columns: TableColumn<ExamAnalyticsData['participants'][0]>[] = [
    { key: 'code', header: 'Result ID', render: (r) => <Link href={`/admin/results/${r._id}`} style={{ color: '#2563eb', fontWeight: 600 }}>{r.resultCode}</Link> },
    { key: 'student', header: 'Candidate', render: (r) => r.studentId?.name || 'Unknown' },
    { key: 'email', header: 'Email', render: (r) => r.studentId?.email || '-' },
    { key: 'score', header: 'Score', render: (r) => `${r.marksObtained}/${r.totalMarks} (${r.percentage}%)` },
    { key: 'grade', header: 'Grade', render: (r) => <strong>{r.grade}</strong> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge label={r.passed ? 'Passed' : 'Failed'} /> },
    { key: 'time', header: 'Time', render: (r) => formatReadableDuration(r.timeTakenSeconds) },
    { key: 'date', header: 'Submitted', render: (r) => formatDateTime(r.submittedAt) },
  ];

  return (
    <AdminLayout
      title={data ? data.exam.title : 'Examination Details'}
      subtitle="Participants, scores, and exam-level analytics"
      actions={
        <Button
          variant="outline"
          onClick={() => apiDownloadFile(`/admin/results/export?format=xlsx&examId=${examId}`, 'exam-results.xlsx')}
          leftIcon={<Download size={16} />}
        >
          Export Exam Results
        </Button>
      }
    >
      <div style={{ marginBottom: 14 }}>
        <Link href="/admin/exams" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: '0.875rem' }}>
          <ArrowLeft size={15} /> Back to Examinations
        </Link>
      </div>

      {loading || !data ? (
        <LoadingState message="Loading examination analytics..." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Total Attempts</div><strong style={{ fontSize: '1.4rem' }}>{data.kpis.totalAttempts}</strong></Card>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Completed</div><strong style={{ fontSize: '1.4rem' }}>{data.kpis.completedAttempts}</strong></Card>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Average Score</div><strong style={{ fontSize: '1.4rem' }}>{data.kpis.averageScore}%</strong></Card>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Pass Rate</div><strong style={{ fontSize: '1.4rem' }}>{data.kpis.passPercentage}%</strong></Card>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
            <Card>
              <CardHeader title="Score Distribution" />
              <ScoreDistributionBarChart data={data.charts.scoreDistribution} />
            </Card>
            <Card>
              <CardHeader title="Pass vs Fail" />
              <PassFailChart passed={data.charts.passVsFail.passed} failed={data.charts.passVsFail.failed} />
            </Card>
          </div>

          <Card>
            <CardHeader title="Participants & Results" />
            <DataTable columns={columns} rows={data.participants} rowKey={(r) => r._id} />
          </Card>
        </div>
      )}
    </AdminLayout>
  );
}
