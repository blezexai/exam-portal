'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from '@/layouts/AdminLayout';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Input';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DataTable, TableColumn } from '@/components/ui/DataTable';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, LoadingState } from '@/components/ui/EmptyState';
import { apiRequest } from '@/services/apiClient';
import { PaginationMeta } from '@/types';
import { formatDateTime } from '@/utils/format';

interface AuditRow {
  _id: string;
  adminEmail: string;
  action: string;
  entityType: string;
  entityId?: string;
  description: string;
  ipAddress?: string;
  timestamp: string;
}

export default function AdminAuditLogsPage() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [entityType, setEntityType] = useState('all');
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(
    (page = 1) => {
      setLoading(true);
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (entityType !== 'all') params.set('entityType', entityType);

      apiRequest<AuditRow[]>(`/admin/audit-logs?${params.toString()}`)
        .then((res) => {
          setRows(res.data || []);
          if (res.meta) setMeta(res.meta);
        })
        .finally(() => setLoading(false));
    },
    [entityType]
  );

  useEffect(() => {
    loadLogs(1);
  }, [loadLogs]);

  const columns: TableColumn<AuditRow>[] = [
    { key: 'time', header: 'Timestamp', render: (l) => formatDateTime(l.timestamp) },
    { key: 'admin', header: 'Administrator', render: (l) => l.adminEmail },
    { key: 'entity', header: 'Entity', render: (l) => <StatusBadge label={l.entityType} tone="info" /> },
    { key: 'action', header: 'Action', render: (l) => <code>{l.action}</code> },
    { key: 'desc', header: 'Description', render: (l) => l.description },
  ];

  return (
    <AdminLayout
      title="Activity Audit Logs"
      subtitle="Immutable read-only audit trail of sensitive administrator actions"
    >
      <Card padding="sm">
        <div style={{ maxWidth: 300 }}>
          <Select
            label="Filter by Entity Type"
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            options={[
              { value: 'all', label: 'All Entities' },
              { value: 'auth', label: 'Authentication' },
              { value: 'exam', label: 'Examinations' },
              { value: 'question', label: 'Questions' },
              { value: 'student', label: 'Students' },
              { value: 'result', label: 'Results' },
              { value: 'export', label: 'Exports' },
              { value: 'settings', label: 'Settings' },
            ]}
          />
        </div>
      </Card>

      <div style={{ marginTop: 18 }}>
        {loading ? (
          <LoadingState message="Loading audit logs..." />
        ) : rows.length === 0 ? (
          <EmptyState title="No Activity Recorded" description="Admin actions will appear here." />
        ) : (
          <Card padding="sm">
            <DataTable columns={columns} rows={rows} rowKey={(r) => r._id} />
            <Pagination meta={meta} onPageChange={loadLogs} />
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
