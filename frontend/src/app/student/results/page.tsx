'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, Eye } from 'lucide-react';
import { StudentLayout } from '@/layouts/StudentLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { DataTable, TableColumn } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, LoadingState } from '@/components/ui/EmptyState';
import { useAuth } from '@/hooks/useAuth';
import { apiRequest } from '@/services/apiClient';
import { PaginationMeta } from '@/types';
import { formatDateTime } from '@/utils/format';

interface StudentResultRow {
  id: string;
  resultCode: string;
  examTitle: string;
  examCategory: string;
  submittedAt: string;
  delayed: boolean;
  marksObtained: number | null;
  totalMarks: number | null;
  percentage: number | null;
  grade: string | null;
  passed: boolean | null;
}

export default function StudentResultHistoryPage() {
  const { user, loading: authLoading } = useAuth();
  const [rows, setRows] = useState<StudentResultRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const loadResults = (page = 1) => {
    setLoading(true);
    apiRequest<StudentResultRow[]>(`/student/results?page=${page}&limit=15`)
      .then((res) => {
        setRows(res.data || []);
        if (res.meta) setMeta(res.meta);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!authLoading && user?.role === 'student') {
      loadResults(1);
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, user]);

  const columns: TableColumn<StudentResultRow>[] = [
    { key: 'exam', header: 'Examination', render: (r) => <strong>{r.examTitle}</strong> },
    { key: 'date', header: 'Date Attempted', render: (r) => formatDateTime(r.submittedAt) },
    {
      key: 'score',
      header: 'Score',
      render: (r) => (r.delayed ? 'Pending Release' : `${r.marksObtained} / ${r.totalMarks}`),
    },
    {
      key: 'pct',
      header: 'Percentage',
      render: (r) => (r.delayed ? '-' : `${r.percentage}%`),
    },
    {
      key: 'grade',
      header: 'Grade',
      render: (r) => (r.delayed ? '-' : <strong>{r.grade}</strong>),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) =>
        r.delayed ? (
          <StatusBadge label="Pending" tone="info" />
        ) : (
          <StatusBadge label={r.passed ? 'Passed' : 'Failed'} />
        ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (r) => (
        <Link href={`/results/${r.id}`}>
          <Button variant="outline" size="sm" leftIcon={<Eye size={14} />}>
            View Result
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <StudentLayout>
      {authLoading || loading ? (
        <LoadingState message="Loading your examination history..." />
      ) : !user || user.role !== 'student' ? (
        <EmptyState
          title="Student Login Required"
          description="Sign in with your student account to view your previous examination results."
          icon={<Award size={28} />}
          action={
            <Link href="/login">
              <Button>Sign In</Button>
            </Link>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No Results Yet"
          description="You have not completed any examinations under this account yet."
          icon={<Award size={28} />}
          action={
            <Link href="/">
              <Button>Browse Examinations</Button>
            </Link>
          }
        />
      ) : (
        <Card>
          <CardHeader title="My Examination Results" subtitle="Complete history of your completed assessments" />
          <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
          <Pagination meta={meta} onPageChange={loadResults} />
        </Card>
      )}
    </StudentLayout>
  );
}
