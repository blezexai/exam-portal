'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Home, FileCheck2 } from 'lucide-react';
import { StudentLayout } from '@/layouts/StudentLayout';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState, LoadingState } from '@/components/ui/EmptyState';
import { StudentResultView } from '@/types';
import { apiRequest, ApiError } from '@/services/apiClient';
import { formatDateTime } from '@/utils/format';
import styles from './ResultPage.module.scss';

export default function ResultThankYouPage() {
  const { resultId } = useParams<{ resultId: string }>();
  const searchParams = useSearchParams();

  const [result, setResult] = useState<StudentResultView | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    }

    const queryToken = searchParams.get('token');
    const storedToken = window.sessionStorage.getItem(`result_token_${resultId}`);
    const resultToken = queryToken || storedToken || undefined;

    if (queryToken) {
      window.sessionStorage.setItem(`result_token_${resultId}`, queryToken);
    }

    apiRequest<StudentResultView>(`/results/${resultId}`, { resultToken })
      .then((res) => setResult(res.data))
      .catch((err) =>
        setErrorMsg(
          err instanceof ApiError ? err.message : 'Unable to verify examination submission.'
        )
      )
      .finally(() => setLoading(false));
  }, [resultId, searchParams]);

  return (
    <StudentLayout>
      <div className={styles.wrap}>
        {loading ? (
          <LoadingState message="Confirming your submission..." />
        ) : errorMsg || !result ? (
          <EmptyState
            title="Submission Confirmation Unavailable"
            description={errorMsg || 'This confirmation could not be loaded.'}
            action={
              <Link href="/">
                <Button leftIcon={<Home size={16} />}>Back to Examinations</Button>
              </Link>
            }
          />
        ) : (
          <div className={styles.stack}>
            <Card padding="lg" className={styles.heroCard}>
              <div className={styles.successHeader}>
                <div className={styles.checkBadge} aria-hidden="true">
                  <FileCheck2 size={28} />
                </div>
                <div>
                  <h1 className={styles.title}>Thank You for Taking the Examination</h1>
                  <p className={styles.subtitle}>
                    Thank you, <strong>{result.studentName}</strong>, for completing{' '}
                    <strong>{result.examTitle}</strong>. Your responses have been submitted
                    successfully.
                  </p>
                </div>
              </div>

              <div className={styles.detailsGrid}>
                <div>
                  <span className={styles.detailLabel}>Examination</span>
                  <strong className={styles.detailVal}>{result.examTitle}</strong>
                </div>
                <div>
                  <span className={styles.detailLabel}>Candidate Name</span>
                  <strong className={styles.detailVal}>{result.studentName}</strong>
                </div>
                <div>
                  <span className={styles.detailLabel}>Submitted At</span>
                  <strong className={styles.detailVal}>{formatDateTime(result.submittedAt)}</strong>
                </div>
              </div>

              <div className={`${styles.actions} no-print`}>
                <Link href="/">
                  <Button variant="outline" leftIcon={<Home size={16} />}>
                    Return to Examinations
                  </Button>
                </Link>
              </div>
            </Card>
          </div>
        )}
      </div>
    </StudentLayout>
  );
}
