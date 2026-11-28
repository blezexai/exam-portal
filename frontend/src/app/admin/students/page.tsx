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
import { formatDate } from '@/utils/format';

interface StudentRow {
  id: string;
  studentIdCode: string;
  name: string;
  email: string;
  phone: string;
  institution: string;
  status: string;
  createdAt: string;
  examsAttempted: number;
  latestScore: string;
}

export default function AdminStudentsPage() {
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');

  const loadStudents = useCallback(
    (page = 1) => {
      setLoading(true);
      const params = new URLSearchParams({ page: String(page), limit: '15', sortBy });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (statusFilter !== 'all') params.set('status', statusFilter);

      apiRequest<StudentRow[]>(`/admin/students?${params.toString()}`)
        .then((res) => {
          setRows(res.data || []);
          if (res.meta) setMeta(res.meta);
        })
        .finally(() => setLoading(false));
    },
    [debouncedSearch, statusFilter, sortBy]
  );

  useEffect(() => {
    loadStudents(1);
  }, [loadStudents]);

  const columns: TableColumn<StudentRow>[] = [
    { key: 'sid', header: 'Student ID', render: (s) => s.studentIdCode },
    {
      key: 'name',
      header: 'Full Name',
      render: (s) => (
        <Link href={`/admin/students/${s.id}`} style={{ fontWeight: 700, color: '#2563eb' }}>
          {s.name}
        </Link>
      ),
    },
    { key: 'email', header: 'Email', render: (s) => s.email },
    { key: 'phone', header: 'Phone', render: (s) => s.phone },
    { key: 'reg', header: 'Registered', render: (s) => formatDate(s.createdAt) },
    { key: 'attempts', header: 'Attempts', render: (s) => s.examsAttempted },
    { key: 'latest', header: 'Latest Score', render: (s) => s.latestScore },
    { key: 'status', header: 'Status', render: (s) => <StatusBadge label={s.status} /> },
    {
      key: 'action',
      header: 'Details',
      align: 'right',
      render: (s) => (
        <Link href={`/admin/students/${s.id}`}>
          <Button variant="outline" size="sm" leftIcon={<Eye size={14} />}>
            View
          </Button>
        </Link>
      ),
    },
  ];

  return (
    <AdminLayout
      title="Students"
      subtitle="View registered candidates, exam history, and manage student profiles"
      actions={
        <>
          <Button
            variant="outline"
            onClick={() => apiDownloadFile('/admin/students/export?format=csv', 'students.csv')}
            leftIcon={<Download size={16} />}
          >
            Export CSV
          </Button>
          <Button
            variant="outline"
            onClick={() => apiDownloadFile('/admin/students/export?format=xlsx', 'students.xlsx')}
            leftIcon={<Download size={16} />}
          >
            Export Excel
          </Button>
        </>
      }
    >
      <Card padding="sm">
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 12 }}>
          <Input
            placeholder="Search by name, email, phone, or student ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
              { value: 'suspended', label: 'Suspended' },
            ]}
          />
          <Select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            options={[
              { value: 'createdAt', label: 'Newest First' },
              { value: 'name', label: 'Name (A-Z)' },
              { value: 'email', label: 'Email' },
            ]}
          />
        </div>
      </Card>

      <div style={{ marginTop: 18 }}>
        {loading ? (
          <LoadingState message="Loading students..." />
        ) : rows.length === 0 ? (
          <EmptyState title="No Students Found" description="No registered candidates match your filter." />
        ) : (
          <Card padding="sm">
            <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
            <Pagination meta={meta} onPageChange={loadStudents} />
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
