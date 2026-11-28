'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, XCircle, ArrowLeft, Printer } from 'lucide-react';
import { StudentLayout } from '@/layouts/StudentLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState, LoadingState } from '@/components/ui/EmptyState';
import { StudentResultView } from '@/types';
import { formatDateTime, formatReadableDuration } from '@/utils/format';

function ResultLookupViewContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id');
  const [result, setResult] = useState<StudentResultView | null>(null);

  useEffect(() => {
    if (!id) return;
    const raw = window.sessionStorage.getItem(`lookup_result_${id}`);
    if (raw) {
      setResult(JSON.parse(raw));
    }
  }, [id]);

  return (
    <StudentLayout>
      <div style={{ maxWidth: 780, margin: '0 auto' }}>
        <div style={{ marginBottom: 14 }} className="no-print">
          <Link href="/results/lookup" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
            <ArrowLeft size={16} /> New Result Lookup
          </Link>
        </div>

        {!result ? (
          <EmptyState
            title="Lookup Session Expired"
            description="Please enter your Result ID and email again to view your result."
            action={
              <Link href="/results/lookup">
                <Button>Go to Lookup</Button>
              </Link>
            }
          />
        ) : (
          <Card padding="lg">
            <CardHeader
              title={result.examTitle}
              subtitle={`Result ID: ${result.resultCode} • Candidate: ${result.studentName}`}
              actions={
                result.features?.allowPdfDownload && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => window.print()}
                    leftIcon={<Printer size={15} />}
                    className="no-print"
                  >
                    Print Summary
                  </Button>
                )
              }
            />
            {result.summary ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 14 }}>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>SCORE</div>
                  <strong style={{ fontSize: '1.35rem' }}>
                    {result.summary.marksObtained} / {result.summary.totalMarks}
                  </strong>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>PERCENTAGE</div>
                  <strong style={{ fontSize: '1.35rem' }}>{result.summary.percentage}%</strong>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>GRADE</div>
                  <strong style={{ fontSize: '1.35rem', color: result.summary.gradeColor || '#2563eb' }}>
                    {result.summary.grade}
                  </strong>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>STATUS</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: result.summary.passed ? '#047857' : '#b91c1c' }}>
                    {result.summary.passed ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                    {result.summary.passed ? 'Passed' : 'Needs Improvement'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>TIME TAKEN</div>
                  <strong>{formatReadableDuration(result.timeTakenSeconds)}</strong>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>SUBMITTED</div>
                  <strong>{formatDateTime(result.submittedAt)}</strong>
                </div>
              </div>
            ) : (
              <p>Results for this examination are pending administrator release.</p>
            )}
          </Card>
        )}
      </div>
    </StudentLayout>
  );
}

export default function ResultLookupViewPage() {
  return (
    <Suspense fallback={<LoadingState message="Loading result..." />}>
      <ResultLookupViewContent />
    </Suspense>
  );
}
