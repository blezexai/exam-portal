'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Play } from 'lucide-react';
import { StudentLayout } from '@/layouts/StudentLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState, LoadingState } from '@/components/ui/EmptyState';
import { PublicExam } from '@/types';
import { apiRequest, ApiError } from '@/services/apiClient';
import { useToast } from '@/hooks/useToast';
import styles from '../ExamFlow.module.scss';

export default function ExamInstructionsPage() {
  const { examId } = useParams<{ examId: string }>();
  const router = useRouter();
  const { showToast } = useToast();

  const [exam, setExam] = useState<PublicExam | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<PublicExam>(`/exams/${examId}`)
      .then((res) => setExam(res.data))
      .catch((err) => setErrorMsg(err.message || 'Examination is unavailable.'))
      .finally(() => setLoading(false));
  }, [examId]);

  const handleStartExam = async () => {
    if (!exam || !accepted) return;

    // Trigger fullscreen synchronously inside the click user-gesture
    if (typeof document !== 'undefined' && document.fullscreenEnabled && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => undefined);
    }

    const regToken = window.sessionStorage.getItem(`exam_reg_${exam._id}`);
    setStarting(true);
    try {
      const res = await apiRequest<{
        attemptId: string;
        attemptToken: string;
        resumed: boolean;
      }>(`/exams/${exam._id}/start`, {
        method: 'POST',
        body: JSON.stringify({
          registrationToken: regToken || undefined,
          acceptedInstructions: true,
        }),
      });

      window.sessionStorage.setItem(`attempt_token_${res.data.attemptId}`, res.data.attemptToken);
      router.push(`/attempt/${res.data.attemptId}`);
    } catch (err) {
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen().catch(() => undefined);
      }
      const msg = err instanceof ApiError ? err.message : 'Unable to start examination.';
      showToast(msg, 'error');
      if (err instanceof ApiError && err.code === 'REGISTRATION_REQUIRED') {
        router.push(`/exams/${exam._id}`);
      }
    } finally {
      setStarting(false);
    }
  };

  return (
    <StudentLayout>
      <div className={styles.narrowWrap}>
        <Link href={`/exams/${examId}`} className={styles.backLink}>
          <ArrowLeft size={16} /> Back to Registration
        </Link>

        {loading ? (
          <LoadingState message="Loading examination instructions..." />
        ) : errorMsg || !exam ? (
          <EmptyState title="Examination Unavailable" description={errorMsg || 'Not found.'} />
        ) : (
          <Card padding="lg">
            <CardHeader
              title={`${exam.title} — Instructions`}
              subtitle="Please read all examination rules carefully before beginning."
            />

            <div className={styles.metricsStrip}>
              <div className={styles.metricItem}>
                <span>Total Questions</span>
                <strong>{exam.totalQuestions} MCQs</strong>
              </div>
              <div className={styles.metricItem}>
                <span>Total Marks</span>
                <strong>{exam.totalMarks}</strong>
              </div>
              <div className={styles.metricItem}>
                <span>Duration</span>
                <strong>{exam.durationMinutes} Minutes</strong>
              </div>
              <div className={styles.metricItem}>
                <span>Passing Marks</span>
                <strong>{exam.passingMarks}</strong>
              </div>
              <div className={styles.metricItem}>
                <span>Negative Marking</span>
                <strong>
                  {exam.settings.negativeMarkingEnabled
                    ? `-${exam.settings.negativeMarksPerQuestion} / wrong`
                    : 'None'}
                </strong>
              </div>
              <div className={styles.metricItem}>
                <span>Attempts Allowed</span>
                <strong>{exam.maxAttempts}</strong>
              </div>
            </div>

            <div className={styles.instructionBlock}>
              <h3>Examination Specific Instructions</h3>
              <p>{exam.instructions}</p>
            </div>

            <div className={styles.warningBanner}>
              <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Important Rules, Navigation & Connectivity Warnings</strong>
                <ul>
                  <li>
                    Navigation:{' '}
                    {exam.settings.allowBackNavigation
                      ? 'You may move forward and backward between questions and use the question palette.'
                      : 'Forward-only navigation is enforced for this exam.'}
                  </li>
                  <li>
                    Answers autosave automatically. If your browser refreshes or connection drops
                    briefly, reopen the exam URL to recover your saved progress.
                  </li>
                  <li>
                    The examination runs in full-screen mode until you submit. Do not exit
                    full-screen or switch tabs during the test.
                  </li>
                  <li>
                    The countdown timer is controlled strictly by the server. Refreshing the page
                    will not reset or pause the timer.
                  </li>
                  <li>
                    {exam.settings.autoSubmitOnExpiry
                      ? 'When time expires, your examination will be automatically submitted and evaluated.'
                      : 'Ensure you submit your examination before the timer reaches 00:00.'}
                  </li>
                </ul>
              </div>
            </div>

            <label className={styles.checkboxRow}>
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
              />
              <span>I have read and understood the examination instructions.</span>
            </label>

            <div className={styles.formFooter}>
              <Button
                size="lg"
                disabled={!accepted}
                loading={starting}
                onClick={handleStartExam}
                leftIcon={<Play size={17} />}
              >
                Start Examination
              </Button>
            </div>
          </Card>
        )}
      </div>
    </StudentLayout>
  );
}
