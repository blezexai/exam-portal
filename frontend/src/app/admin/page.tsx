'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  FileText,
  CheckCircle,
  Activity,
  Award,
  TrendingUp,
  Clock,
  Layers,
} from 'lucide-react';
import { AdminLayout } from '@/layouts/AdminLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LoadingState } from '@/components/ui/EmptyState';
import {
  ExamComparisonBarChart,
  GradeDoughnutChart,
  ParticipationLineChart,
  PassFailChart,
  ScoreDistributionBarChart,
} from '@/components/ui/Charts';
import { apiRequest } from '@/services/apiClient';
import { formatDateTime } from '@/utils/format';
import styles from './AdminDashboard.module.scss';

interface DashboardData {
  kpis: {
    totalStudents: number;
    totalExams: number;
    publishedExams: number;
    totalAttempts: number;
    completedAttempts: number;
    activeAttempts: number;
    averageScore: number;
    passPercentage: number;
  };
  charts: {
    participationOverTime: Array<{ date: string; count: number; avgPercentage: number }>;
    scoreDistribution: Array<{ range: string; count: number }>;
    gradeDistribution: Array<{ grade: string; count: number; color: string }>;
    passVsFail: { passed: number; failed: number };
    examComparison: Array<{ examTitle: string; avgPercentage: number; passRate: number }>;
    hardestQuestions: Array<{ _id: string; questionCode: string; questionText: string; accuracy: number; delivered: number }>;
    easiestQuestions: Array<{ _id: string; questionCode: string; questionText: string; accuracy: number; delivered: number }>;
  };
  recentAttempts: Array<{
    _id: string;
    status: string;
    startedAt: string;
    registrationSnapshot?: { fullName: string; email: string };
    examId?: { title: string };
  }>;
  recentActivity: Array<{
    _id: string;
    adminEmail: string;
    action: string;
    description: string;
    timestamp: string;
  }>;
  upcomingExams: Array<{
    _id: string;
    title: string;
    status: string;
    startDate?: string;
    durationMinutes: number;
    totalQuestions: number;
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [exams, setExams] = useState<Array<{ _id: string; title: string }>>([]);
  const [examId, setExamId] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchDashboard = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (examId !== 'all') params.set('examId', examId);
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);

    apiRequest<DashboardData>(`/admin/analytics/dashboard?${params.toString()}`)
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, [examId, startDate, endDate]);

  useEffect(() => {
    apiRequest<Array<{ _id: string; title: string }>>('/admin/exams?limit=100')
      .then((res) => setExams(res.data || []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  return (
    <AdminLayout
      title="Dashboard"
      subtitle="Real-time overview of examination activity, candidate performance, and question metrics"
      actions={
        <Link href="/admin/exams">
          <Button>Manage Exams</Button>
        </Link>
      }
    >
      <Card className={styles.filterCard} padding="sm">
        <div className={styles.filterRow}>
          <Select
            label="Filter by Examination"
            value={examId}
            onChange={(e) => setExamId(e.target.value)}
            options={[
              { value: 'all', label: 'All Examinations' },
              ...exams.map((ex) => ({ value: ex._id, label: ex.title })),
            ]}
          />
          <Input
            label="From Date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <Input
            label="To Date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
          <div style={{ alignSelf: 'flex-end' }}>
            <Button
              variant="outline"
              onClick={() => {
                setExamId('all');
                setStartDate('');
                setEndDate('');
              }}
            >
              Reset
            </Button>
          </div>
        </div>
      </Card>

      {loading || !data ? (
        <LoadingState message="Calculating analytics from database..." />
      ) : (
        <div className={styles.stack}>
          <div className={styles.kpiGrid}>
            <Card padding="sm" className={styles.kpiCard}>
              <div className={styles.kpiHead}><span>Total Students</span><Users size={18} /></div>
              <strong className={styles.kpiVal}>{data.kpis.totalStudents}</strong>
            </Card>
            <Card padding="sm" className={styles.kpiCard}>
              <div className={styles.kpiHead}><span>Total Examinations</span><FileText size={18} /></div>
              <strong className={styles.kpiVal}>{data.kpis.totalExams}</strong>
            </Card>
            <Card padding="sm" className={styles.kpiCard}>
              <div className={styles.kpiHead}><span>Published Exams</span><CheckCircle size={18} /></div>
              <strong className={styles.kpiVal}>{data.kpis.publishedExams}</strong>
            </Card>
            <Card padding="sm" className={styles.kpiCard}>
              <div className={styles.kpiHead}><span>Total Attempts</span><Layers size={18} /></div>
              <strong className={styles.kpiVal}>{data.kpis.totalAttempts}</strong>
            </Card>
            <Card padding="sm" className={styles.kpiCard}>
              <div className={styles.kpiHead}><span>Completed Attempts</span><Award size={18} /></div>
              <strong className={styles.kpiVal}>{data.kpis.completedAttempts}</strong>
            </Card>
            <Card padding="sm" className={styles.kpiCard}>
              <div className={styles.kpiHead}><span>Active Attempts</span><Clock size={18} /></div>
              <strong className={styles.kpiVal}>{data.kpis.activeAttempts}</strong>
            </Card>
            <Card padding="sm" className={styles.kpiCard}>
              <div className={styles.kpiHead}><span>Average Score</span><TrendingUp size={18} /></div>
              <strong className={styles.kpiVal}>{data.kpis.averageScore}%</strong>
            </Card>
            <Card padding="sm" className={styles.kpiCard}>
              <div className={styles.kpiHead}><span>Pass Percentage</span><Activity size={18} /></div>
              <strong className={styles.kpiVal}>{data.kpis.passPercentage}%</strong>
            </Card>
          </div>

          <div className={styles.chartsTwoCol}>
            <Card>
              <CardHeader title="Exam Participation Over Time" subtitle="Completed submissions by date" />
              <ParticipationLineChart data={data.charts.participationOverTime} />
            </Card>
            <Card>
              <CardHeader title="Score Distribution" subtitle="Candidates grouped by percentage range" />
              <ScoreDistributionBarChart data={data.charts.scoreDistribution} />
            </Card>
          </div>

          <div className={styles.chartsThreeCol}>
            <Card>
              <CardHeader title="Grade Distribution" />
              <GradeDoughnutChart data={data.charts.gradeDistribution} />
            </Card>
            <Card>
              <CardHeader title="Pass vs Fail Breakdown" />
              <PassFailChart
                passed={data.charts.passVsFail.passed}
                failed={data.charts.passVsFail.failed}
              />
            </Card>
            <Card>
              <CardHeader title="Exam Performance Comparison" />
              <ExamComparisonBarChart data={data.charts.examComparison} />
            </Card>
          </div>

          <div className={styles.chartsTwoCol}>
            <Card>
              <CardHeader title="Most Difficult Questions" subtitle="Lowest accuracy across attempts" />
              <div className={styles.listStack}>
                {data.charts.hardestQuestions.length === 0 ? (
                  <p className={styles.muted}>No evaluated question data yet.</p>
                ) : (
                  data.charts.hardestQuestions.map((q) => (
                    <div key={q._id} className={styles.listItem}>
                      <div>
                        <strong>{q.questionCode}</strong>: {q.questionText.slice(0, 80)}...
                      </div>
                      <StatusBadge label={`${q.accuracy}% accuracy`} tone="danger" />
                    </div>
                  ))
                )}
              </div>
            </Card>
            <Card>
              <CardHeader title="Easiest Questions" subtitle="Highest accuracy across attempts" />
              <div className={styles.listStack}>
                {data.charts.easiestQuestions.length === 0 ? (
                  <p className={styles.muted}>No evaluated question data yet.</p>
                ) : (
                  data.charts.easiestQuestions.map((q) => (
                    <div key={q._id} className={styles.listItem}>
                      <div>
                        <strong>{q.questionCode}</strong>: {q.questionText.slice(0, 80)}...
                      </div>
                      <StatusBadge label={`${q.accuracy}% accuracy`} tone="success" />
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          <div className={styles.chartsThreeCol}>
            <Card>
              <CardHeader title="Recent Exam Attempts" />
              <div className={styles.listStack}>
                {data.recentAttempts.map((a) => (
                  <div key={a._id} className={styles.listItem}>
                    <div>
                      <strong>{a.registrationSnapshot?.fullName || 'Candidate'}</strong>
                      <div className={styles.muted}>{a.examId?.title || 'Exam'}</div>
                    </div>
                    <StatusBadge label={a.status} />
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <CardHeader title="Upcoming & Active Exams" />
              <div className={styles.listStack}>
                {data.upcomingExams.map((e) => (
                  <div key={e._id} className={styles.listItem}>
                    <div>
                      <strong>{e.title}</strong>
                      <div className={styles.muted}>{e.totalQuestions} Qs • {e.durationMinutes}m</div>
                    </div>
                    <StatusBadge label={e.status} />
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <CardHeader title="Recent Admin Activity" />
              <div className={styles.listStack}>
                {data.recentActivity.map((log) => (
                  <div key={log._id} className={styles.listItem}>
                    <div>
                      <strong>{log.action}</strong>
                      <div className={styles.muted}>{log.description}</div>
                    </div>
                    <span className={styles.muted}>{formatDateTime(log.timestamp)}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
