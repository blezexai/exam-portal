'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  XCircle,
  Printer,
  Share2,
  Clock,
  Home,
  FileCheck2,
} from 'lucide-react';
import { StudentLayout } from '@/layouts/StudentLayout';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState, LoadingState } from '@/components/ui/EmptyState';
import { StudentResultView } from '@/types';
import { apiRequest, ApiError } from '@/services/apiClient';
import { formatDateTime, formatReadableDuration } from '@/utils/format';
import { useToast } from '@/hooks/useToast';
import styles from './ResultPage.module.scss';

export default function ResultThankYouPage() {
  const { resultId } = useParams<{ resultId: string }>();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const [result, setResult] = useState<StudentResultView | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const queryToken = searchParams.get('token');
    const storedToken = window.sessionStorage.getItem(`result_token_${resultId}`);
    const resultToken = queryToken || storedToken || undefined;

    if (queryToken) {
      window.sessionStorage.setItem(`result_token_${resultId}`, queryToken);
    }

    apiRequest<StudentResultView>(`/results/${resultId}`, { resultToken })
      .then((res) => setResult(res.data))
      .catch((err) =>
        setErrorMsg(err instanceof ApiError ? err.message : 'Unable to load examination result.')
      )
      .finally(() => setLoading(false));
  }, [resultId, searchParams]);

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('Result verification URL copied to clipboard.', 'success');
    } catch {
      showToast('Copy the current browser URL to share this result.', 'info');
    }
  };

  return (
    <StudentLayout>
      <div className={styles.wrap}>
        {loading ? (
          <LoadingState message="Loading your examination result..." />
        ) : errorMsg || !result ? (
          <EmptyState
            title="Result Unavailable"
            description={errorMsg || 'This result could not be found or you do not have access.'}
            action={
              <Link href="/results/lookup">
                <Button>Lookup Result by ID</Button>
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
                  <h1 className={styles.title}>Examination Submitted Successfully</h1>
                  <p className={styles.subtitle}>
                    Thank you, <strong>{result.studentName}</strong>, for completing your examination.
                  </p>
                </div>
              </div>

              {result.summary ? (
                <>
                  <div className={styles.scoreSection}>
                    {result.showScoreAndGrade && result.summary.marksObtained !== null && (
                      <div className={styles.scoreGrid}>
                        <div className={styles.scoreCard}>
                          <span className={styles.scoreLabel}>Score Obtained</span>
                          <strong className={styles.scoreBig}>
                            {result.summary.marksObtained} / {result.summary.totalMarks}
                          </strong>
                        </div>
                        <div className={styles.scoreCard}>
                          <span className={styles.scoreLabel}>Percentage</span>
                          <strong className={styles.scoreBig}>{result.summary.percentage}%</strong>
                        </div>
                        <div className={styles.scoreCard}>
                          <span className={styles.scoreLabel}>Grade</span>
                          <strong
                            className={styles.gradeText}
                            style={{ color: result.summary.gradeColor || '#2563eb' }}
                          >
                            {result.summary.grade}
                          </strong>
                          {result.summary.gradeDescription && (
                            <span className={styles.gradeSub}>{result.summary.gradeDescription}</span>
                          )}
                        </div>
                        <div className={styles.scoreCard}>
                          <span className={styles.scoreLabel}>Status</span>
                          <div
                            className={`${styles.passPill} ${
                              result.summary.passed ? styles.passed : styles.notPassed
                            }`}
                          >
                            {result.summary.passed ? (
                              <>
                                <CheckCircle2 size={18} /> Passed
                              </>
                            ) : (
                              <>
                                <XCircle size={18} /> Needs Improvement / Not Passed
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className={styles.breakdownGrid}>
                      <div className={styles.breakdownItem}>
                        <span>Total Questions</span>
                        <strong>{result.summary.totalQuestions}</strong>
                      </div>
                      <div className={styles.breakdownItem}>
                        <span>Correct Answers</span>
                        <strong className={styles.green}>{result.summary.correctCount}</strong>
                      </div>
                      <div className={styles.breakdownItem}>
                        <span>Incorrect Answers</span>
                        <strong className={styles.red}>{result.summary.incorrectCount}</strong>
                      </div>
                      <div className={styles.breakdownItem}>
                        <span>Unanswered</span>
                        <strong>{result.summary.unansweredCount}</strong>
                      </div>
                      <div className={styles.breakdownItem}>
                        <span>Time Taken</span>
                        <strong>{formatReadableDuration(result.timeTakenSeconds)}</strong>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className={styles.delayedBox}>
                  <Clock size={22} />
                  <div>
                    <strong>Results Pending Release</strong>
                    <p>
                      Your submission has been recorded and evaluated. Scores for this examination
                      are scheduled for delayed release by the administrator.
                    </p>
                  </div>
                </div>
              )}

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
                  <span className={styles.detailLabel}>Result ID</span>
                  <strong className={styles.detailVal}>{result.resultCode}</strong>
                </div>
                <div>
                  <span className={styles.detailLabel}>Exam Date</span>
                  <strong className={styles.detailVal}>{formatDateTime(result.examDate)}</strong>
                </div>
                <div>
                  <span className={styles.detailLabel}>Submission Time</span>
                  <strong className={styles.detailVal}>{formatDateTime(result.submittedAt)}</strong>
                </div>
              </div>

              <div className={`${styles.actions} no-print`}>
                <Link href="/">
                  <Button variant="outline" leftIcon={<Home size={16} />}>
                    Back to Examinations
                  </Button>
                </Link>
                {result.features?.allowPdfDownload && (
                  <Button
                    variant="outline"
                    onClick={() => window.print()}
                    leftIcon={<Printer size={16} />}
                  >
                    Print / Save PDF Summary
                  </Button>
                )}
                {result.features?.allowVerificationShare && (
                  <Button
                    variant="primary"
                    onClick={handleCopyShareLink}
                    leftIcon={<Share2 size={16} />}
                  >
                    Copy Result Verification URL
                  </Button>
                )}
              </div>
            </Card>
          </div>
        )}
      </div>
    </StudentLayout>
  );
}
