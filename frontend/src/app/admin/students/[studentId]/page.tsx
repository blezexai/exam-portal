'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Edit } from 'lucide-react';
import { AdminLayout } from '@/layouts/AdminLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DataTable, TableColumn } from '@/components/ui/DataTable';
import { LoadingState } from '@/components/ui/EmptyState';
import { apiRequest, ApiError } from '@/services/apiClient';
import { useToast } from '@/hooks/useToast';
import { formatDateTime } from '@/utils/format';

interface StudentDetailData {
  student: {
    _id: string;
    name: string;
    email: string;
    phone: string;
    studentIdCode?: string;
    institution?: string;
    status: 'active' | 'inactive' | 'suspended';
    createdAt: string;
  };
  stats: {
    totalAttempts: number;
    completedExams: number;
    averagePercentage: number;
    bestPercentage: number;
  };
  results: Array<{
    _id: string;
    resultCode: string;
    marksObtained: number;
    totalMarks: number;
    percentage: number;
    grade: string;
    passed: boolean;
    submittedAt: string;
    examId?: { title: string };
  }>;
}

export default function AdminStudentDetailPage() {
  const { studentId } = useParams<{ studentId: string }>();
  const { showToast } = useToast();
  const [data, setData] = useState<StudentDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    studentIdCode: '',
    institution: '',
    status: 'active' as 'active' | 'inactive' | 'suspended',
  });

  const loadDetail = useCallback(() => {
    setLoading(true);
    apiRequest<StudentDetailData>(`/admin/students/${studentId}`)
      .then((res) => {
        setData(res.data);
        setForm({
          name: res.data.student.name,
          email: res.data.student.email,
          phone: res.data.student.phone,
          studentIdCode: res.data.student.studentIdCode || '',
          institution: res.data.student.institution || '',
          status: res.data.student.status,
        });
      })
      .finally(() => setLoading(false));
  }, [studentId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest(`/admin/students/${studentId}`, {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      showToast('Student profile updated.', 'success');
      setEditOpen(false);
      loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Update failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const resultCols: TableColumn<StudentDetailData['results'][0]>[] = [
    { key: 'code', header: 'Result ID', render: (r) => <Link href={`/admin/results/${r._id}`} style={{ color: '#2563eb', fontWeight: 600 }}>{r.resultCode}</Link> },
    { key: 'exam', header: 'Examination', render: (r) => r.examId?.title || 'Exam' },
    { key: 'score', header: 'Score', render: (r) => `${r.marksObtained}/${r.totalMarks} (${r.percentage}%)` },
    { key: 'grade', header: 'Grade', render: (r) => <strong>{r.grade}</strong> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge label={r.passed ? 'Passed' : 'Failed'} /> },
    { key: 'date', header: 'Date', render: (r) => formatDateTime(r.submittedAt) },
  ];

  return (
    <AdminLayout
      title={data ? data.student.name : 'Student Details'}
      subtitle={data?.student.email}
      actions={
        <Button variant="outline" onClick={() => setEditOpen(true)} leftIcon={<Edit size={16} />}>
          Edit Student
        </Button>
      }
    >
      <div style={{ marginBottom: 14 }}>
        <Link href="/admin/students" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: '0.875rem' }}>
          <ArrowLeft size={15} /> Back to Students
        </Link>
      </div>

      {loading || !data ? (
        <LoadingState message="Loading student profile..." />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Exams Attempted</div><strong style={{ fontSize: '1.4rem' }}>{data.stats.totalAttempts}</strong></Card>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Completed Exams</div><strong style={{ fontSize: '1.4rem' }}>{data.stats.completedExams}</strong></Card>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Average Score</div><strong style={{ fontSize: '1.4rem' }}>{data.stats.averagePercentage}%</strong></Card>
            <Card padding="sm"><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Best Score</div><strong style={{ fontSize: '1.4rem' }}>{data.stats.bestPercentage}%</strong></Card>
          </div>

          <Card>
            <CardHeader title="Personal Information" />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Full Name</div><strong>{data.student.name}</strong></div>
              <div><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Email</div><strong>{data.student.email}</strong></div>
              <div><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Mobile</div><strong>{data.student.phone}</strong></div>
              <div><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Student ID</div><strong>{data.student.studentIdCode || '-'}</strong></div>
              <div><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Institution</div><strong>{data.student.institution || '-'}</strong></div>
              <div><div style={{ fontSize: '0.75rem', color: '#64748b' }}>Account Status</div><StatusBadge label={data.student.status} /></div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Examination History" />
            <DataTable columns={resultCols} rows={data.results} rowKey={(r) => r._id} />
          </Card>
        </div>
      )}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Student Information">
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Input label="Full Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label="Phone" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input label="Student ID" value={form.studentIdCode} onChange={(e) => setForm({ ...form, studentIdCode: e.target.value })} />
          <Input label="Institution" value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })} />
          <Select
            label="Status"
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'inactive' | 'suspended' })}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
              { value: 'suspended', label: 'Suspended' },
            ]}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Changes</Button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
