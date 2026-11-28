'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, Eye } from 'lucide-react';
import { AdminLayout } from '@/layouts/AdminLayout';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DataTable, TableColumn } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, LoadingState } from '@/components/ui/EmptyState';
import { apiDownloadFile, apiRequest } from '@/services/apiClient';
import { useDebounce } from '@/hooks/useDebounce';
import { PaginationMeta } from '@/types';
import { formatDateTime, formatReadableDuration } from '@/utils/format';

interface ResultRow {
  id: string;
  resultCode: string;
  studentName: string;
  studentEmail: string;
  examName: string;
  marksObtained: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  passed: boolean;
  timeTakenSeconds: number;
  submittedAt: string;
  isAdjusted: boolean;
}

export default function AdminResultsPage() {
  const [rows, setRows] = useState<ResultRow[]>([]);
  const [exams, setExams] = useState<Array<{ _id: string; title: string }>>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [examId, setExamId] = useState('all');
  const [passed, setPassed] = useState('all');
  const [grade, setGrade] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    apiRequest<Array<{ _id: string; title: string }>>('/admin/exams?limit=100')
      .then((res) => setExams(res.data || []))
      .catch(() => undefined);
  }, []);

  const loadResults = useCallback(
    (page = 1) => {
      setLoading(true);
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (examId !== 'all') params.set('examId', examId);
      if (passed !== 'all') params.set('passed', passed);
      if (grade !== 'all') params.set('grade', grade);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      apiRequest<ResultRow[]>(`/admin/results?${params.toString()}`)
        .then((res) => {
          setRows(res.data || []);
          if (res.meta) setMeta(res.meta);
        })
        .finally(() => setLoading(false));
    },
    [debouncedSearch, examId, passed, grade, startDate, endDate]
  );

  useEffect(() => {
    loadResults(1);
  }, [loadResults]);

  const exportUrl = (format: 'csv' | 'xlsx') => {
    const params = new URLSearchParams({ format });
    if (examId !== 'all') params.set('examId', examId);
    if (passed !== 'all') params.set('passed', passed);
    if (grade !== 'all') params.set('grade', grade);
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    return `/admin/results/export?${params.toString()}`;
  };

  const columns: TableColumn<ResultRow>[] = [
    {
      key: 'code',
      header: 'Result ID',
      render: (r) => (
        <Link href={`/admin/results/${r.id}`} style={{ fontWeight: 700, color: '#2563eb' }}>
          {r.resultCode}
        </Link>
      ),
    },
    {
      key: 'student',
      header: 'Student',
      render: (r) => (
        <div>
          <strong>{r.studentName}</strong>
          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{r.studentEmail}</div>
        </div>
      ),
    },
    { key: 'exam', header: 'Examination', render: (r) => r.examName },
    { key: 'score', header: 'Score', render: (r) => `${r.marksObtained} / ${r.totalMarks}` },
    { key: 'pct', header: 'Percentage', render: (r) => `${r.percentage}%` },
    {
      key: 'grade',
      header: 'Grade',
      render: (r) => (
        <span>
          <strong>{r.grade}</strong> {r.isAdjusted && <StatusBadge label="Adjusted" tone="purple" />}
        </span>
      ),
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge label={r.passed ? 'Passed' : 'Failed'} /> },
    { key: 'time', header: 'Time Taken', render: (r) => formatReadableDuration(r.timeTakenSeconds) },
    { key: 'date', header: 'Submitted', render: (r) => formatDateTime(r.submittedAt) },
    {
      key: 'action',
      header: 'Inspect',
      align: 'right',
      render: (r) => (
        <Link href={`/admin/results/${r.id}`}>
          <Button variant="outline" size="sm" leftIcon={<Eye size={14} />}>
            Details
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <AdminLayout
      title="Examination Results"
      subtitle="Filter, inspect, adjust, and export student examination results"
      actions={
        <>
          <Button
            variant="outline"
            onClick={() => apiDownloadFile(exportUrl('csv'), 'results.csv')}
            leftIcon={<Download size={16} />}
          >
            Export CSV
          </Button>
          <Button
            variant="outline"
            onClick={() => apiDownloadFile(exportUrl('xlsx'), 'results.xlsx')}
            leftIcon={<Download size={16} />}
          >
            Export Excel
          </Button>
        </>
      }
    >
      <Card padding="sm">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
          <Input
            label="Search"
            placeholder="Result ID, name, or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            label="Examination"
            value={examId}
            onChange={(e) => setExamId(e.target.value)}
            options={[
              { value: 'all', label: 'All Examinations' },
              ...exams.map((ex) => ({ value: ex._id, label: ex.title })),
            ]}
          />
          <Select
            label="Pass / Fail"
            value={passed}
            onChange={(e) => setPassed(e.target.value)}
            options={[
              { value: 'all', label: 'All' },
              { value: 'passed', label: 'Passed' },
              { value: 'failed', label: 'Failed' },
            ]}
          />
          <Select
            label="Grade"
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            options={[
              { value: 'all', label: 'All Grades' },
              { value: 'A+', label: 'A+' },
              { value: 'A', label: 'A' },
              { value: 'B+', label: 'B+' },
              { value: 'B', label: 'B' },
              { value: 'Needs Improvement', label: 'Needs Improvement' },
            ]}
          />
          <Input label="From" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Input label="To" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
      </Card>

      <div style={{ marginTop: 18 }}>
        {loading ? (
          <LoadingState message="Loading results..." />
        ) : rows.length === 0 ? (
          <EmptyState title="No Results Found" description="No examination results match your active filters." />
        ) : (
          <Card padding="sm">
            <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
            <Pagination meta={meta} onPageChange={loadResults} />
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
