'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { LayoutGrid, Maximize2, Send } from 'lucide-react';
import { AttemptQuestion, AttemptWorkspace, OptionKey } from '@/types';
import { apiRequest, ApiError } from '@/services/apiClient';
import { useToast } from '@/hooks/useToast';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, LoadingState } from '@/components/ui/EmptyState';
import { ExamTimer } from '@/features/exam-engine/ExamTimer';
import { QuestionCard } from '@/features/exam-engine/QuestionCard';
import { QuestionPalette } from '@/features/exam-engine/QuestionPalette';
import styles from '@/features/exam-engine/ExamWorkspace.module.scss';

export default function ExamAttemptPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const router = useRouter();
  const { showToast } = useToast();

  const [workspace, setWorkspace] = useState<AttemptWorkspace | null>(null);
  const [questions, setQuestions] = useState<AttemptQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(true);

  const lastVisitedAtRef = useRef<number>(Date.now());
  const attemptTokenRef = useRef<string | undefined>(undefined);

  const enterFullscreen = useCallback(async () => {
    if (typeof document === 'undefined' || !document.fullscreenEnabled) return;
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => undefined);
    }
    setIsFullscreen(Boolean(document.fullscreenElement));
  }, []);

  const exitFullscreen = useCallback(async () => {
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      await document.exitFullscreen().catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const supported = Boolean(document.fullscreenEnabled);
    setFullscreenSupported(supported);
    if (supported) {
      setIsFullscreen(Boolean(document.fullscreenElement));
      if (!document.fullscreenElement) {
        document.documentElement
          .requestFullscreen()
          .then(() => setIsFullscreen(true))
          .catch(() => setIsFullscreen(Boolean(document.fullscreenElement)));
      }
    }

    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const redirectToResult = useCallback(
    async (resultId: string, resultAccessToken?: string) => {
      setSubmitted(true);
      setConfirmOpen(false);
      await exitFullscreen();
      if (resultAccessToken) {
        window.sessionStorage.setItem(`result_token_${resultId}`, resultAccessToken);
        router.replace(`/results/${resultId}?token=${encodeURIComponent(resultAccessToken)}`);
      } else {
        router.replace(`/results/${resultId}`);
      }
    },
    [exitFullscreen, router]
  );

  const loadWorkspace = useCallback(async () => {
    attemptTokenRef.current =
      window.sessionStorage.getItem(`attempt_token_${attemptId}`) || undefined;

    try {
      const res = await apiRequest<AttemptWorkspace>(`/attempts/${attemptId}`, {
        attemptToken: attemptTokenRef.current,
      });
      const data = res.data;

      if (data.status !== 'in_progress' && data.resultId) {
        redirectToResult(data.resultId, data.resultAccessToken);
        return;
      }

      setWorkspace(data);
      const loadedQuestions = data.questions || [];
      // Mark first question visited if not_visited
      if (loadedQuestions[0] && loadedQuestions[0].paletteStatus === 'not_visited') {
        loadedQuestions[0] = { ...loadedQuestions[0], paletteStatus: 'visited_unanswered' };
      }
      setQuestions(loadedQuestions);
      lastVisitedAtRef.current = Date.now();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to load examination session.');
    } finally {
      setLoading(false);
    }
  }, [attemptId, redirectToResult]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const persistAnswer = useCallback(
    async (
      questionId: string,
      payload: {
        selectedAnswer?: OptionKey | null;
        markedForReview?: boolean;
        visited?: boolean;
      }
    ) => {
      const elapsedSec = Math.min(
        600,
        Math.max(0, Math.floor((Date.now() - lastVisitedAtRef.current) / 1000))
      );
      lastVisitedAtRef.current = Date.now();

      setSaving(true);
      try {
        const res = await apiRequest<{
          questionId: string;
          selectedAnswer: OptionKey | null;
          markedForReview: boolean;
          paletteStatus: AttemptQuestion['paletteStatus'];
        }>(`/attempts/${attemptId}/answers`, {
          method: 'PUT',
          attemptToken: attemptTokenRef.current,
          body: JSON.stringify({
            questionId,
            ...payload,
            timeSpentDeltaSeconds: elapsedSec,
          }),
        });

        setQuestions((prev) =>
          prev.map((q) =>
            q.questionId === questionId
              ? {
                  ...q,
                  selectedAnswer: res.data.selectedAnswer,
                  markedForReview: res.data.markedForReview,
                  paletteStatus: res.data.paletteStatus,
                }
              : q
          )
        );
      } catch (err) {
        if (err instanceof ApiError && err.code === 'EXAM_EXPIRED') {
          showToast(err.message, 'warning');
          loadWorkspace();
        } else {
          showToast('Failed to autosave answer. Retrying on next action.', 'error');
        }
      } finally {
        setSaving(false);
      }
    },
    [attemptId, loadWorkspace, showToast]
  );

  const currentQuestion = questions[currentIndex];

  const handleJump = (targetIdx: number) => {
    if (!workspace?.exam?.settings.allowBackNavigation && targetIdx < currentIndex) {
      return;
    }
    const targetQ = questions[targetIdx];
    if (targetQ && targetQ.paletteStatus === 'not_visited') {
      setQuestions((prev) =>
        prev.map((q, idx) =>
          idx === targetIdx ? { ...q, paletteStatus: 'visited_unanswered' } : q
        )
      );
      persistAnswer(targetQ.questionId, { visited: true });
    }
    setCurrentIndex(targetIdx);
    setMobilePaletteOpen(false);
    lastVisitedAtRef.current = Date.now();
  };

  const handleSelectOption = (key: OptionKey) => {
    if (!currentQuestion) return;
    const optimisticStatus = currentQuestion.markedForReview
      ? 'answered_and_marked'
      : 'answered';

    setQuestions((prev) =>
      prev.map((q) =>
        q.questionId === currentQuestion.questionId
          ? { ...q, selectedAnswer: key, paletteStatus: optimisticStatus }
          : q
      )
    );
    persistAnswer(currentQuestion.questionId, { selectedAnswer: key, visited: true });
  };

  const handleClearAnswer = () => {
    if (!currentQuestion) return;
    const optimisticStatus = currentQuestion.markedForReview
      ? 'marked_for_review'
      : 'visited_unanswered';

    setQuestions((prev) =>
      prev.map((q) =>
        q.questionId === currentQuestion.questionId
          ? { ...q, selectedAnswer: null, paletteStatus: optimisticStatus }
          : q
      )
    );
    persistAnswer(currentQuestion.questionId, { selectedAnswer: null, visited: true });
  };

  const handleToggleReview = () => {
    if (!currentQuestion) return;
    const nextMarked = !currentQuestion.markedForReview;
    const optimisticStatus = currentQuestion.selectedAnswer
      ? nextMarked
        ? 'answered_and_marked'
        : 'answered'
      : nextMarked
      ? 'marked_for_review'
      : 'visited_unanswered';

    setQuestions((prev) =>
      prev.map((q) =>
        q.questionId === currentQuestion.questionId
          ? { ...q, markedForReview: nextMarked, paletteStatus: optimisticStatus }
          : q
      )
    );
    persistAnswer(currentQuestion.questionId, { markedForReview: nextMarked, visited: true });
  };

  const submitExamination = useCallback(
    async (submissionType: 'manual' | 'auto_timeout' = 'manual') => {
      if (submitting) return;
      setSubmitting(true);
      try {
        const res = await apiRequest<{
          resultId: string;
          resultCode: string;
          resultAccessToken?: string;
        }>(`/attempts/${attemptId}/submit`, {
          method: 'POST',
          attemptToken: attemptTokenRef.current,
          body: JSON.stringify({ submissionType }),
        });

        showToast(
          submissionType === 'auto_timeout'
            ? 'Time expired. Examination submitted automatically.'
            : 'Examination submitted successfully.',
          'success'
        );
        redirectToResult(res.data.resultId, res.data.resultAccessToken);
      } catch (err) {
        showToast(err instanceof ApiError ? err.message : 'Submission failed.', 'error');
        setSubmitting(false);
      }
    },
    [attemptId, redirectToResult, showToast, submitting]
  );

  // Keyboard navigation support (Alt+Left/Right or 1-4 option keys)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmOpen || !currentQuestion || (fullscreenSupported && !isFullscreen)) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'ArrowRight' && currentIndex < questions.length - 1) {
        handleJump(currentIndex + 1);
      } else if (
        e.key === 'ArrowLeft' &&
        currentIndex > 0 &&
        workspace?.exam?.settings.allowBackNavigation
      ) {
        handleJump(currentIndex - 1);
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        const opt = currentQuestion.options[Number(e.key) - 1];
        if (opt) handleSelectOption(opt.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <LoadingState message="Preparing your examination workspace..." />
      </div>
    );
  }

  if (errorMsg || !workspace || !workspace.exam || !currentQuestion) {
    return (
      <div style={{ maxWidth: 640, margin: '60px auto', padding: 20 }}>
        <EmptyState
          title="Unable to Access Examination"
          description={errorMsg || 'This attempt is invalid or expired.'}
          action={<Button onClick={() => router.push('/')}>Return to Portal</Button>}
        />
      </div>
    );
  }

  const answeredCount = questions.filter((q) => q.selectedAnswer !== null).length;
  const unansweredCount = questions.length - answeredCount;
  const markedCount = questions.filter((q) => q.markedForReview).length;

  return (
    <div className={styles.examShell}>
      <header className={styles.examHeader}>
        <div className={styles.examIdentity}>
          <h1 className={styles.examTitle}>{workspace.exam.title}</h1>
          <div className={styles.studentName}>Candidate: {workspace.studentName}</div>
        </div>

        <div className={styles.headerControls}>
          <ExamTimer
            initialRemainingSeconds={workspace.remainingSeconds || 0}
            serverDeadlineIso={workspace.serverDeadline!}
            serverNowIso={workspace.serverNow!}
            onExpire={() => submitExamination('auto_timeout')}
          />

          <Button
            variant="outline"
            size="sm"
            className={styles.mobilePaletteToggle}
            onClick={() => setMobilePaletteOpen((v) => !v)}
            leftIcon={<LayoutGrid size={16} />}
          >
            Palette
          </Button>

          <Button
            variant="success"
            onClick={() => setConfirmOpen(true)}
            leftIcon={<Send size={16} />}
          >
            Submit Exam
          </Button>
        </div>
      </header>

      <main className={styles.workspace}>
        <QuestionCard
          question={currentQuestion}
          totalQuestions={questions.length}
          allowReview={workspace.exam.settings.allowReview}
          allowBackNavigation={workspace.exam.settings.allowBackNavigation}
          isFirst={currentIndex === 0}
          isLast={currentIndex === questions.length - 1}
          saving={saving}
          onSelectOption={handleSelectOption}
          onClearAnswer={handleClearAnswer}
          onToggleReview={handleToggleReview}
          onPrev={() => handleJump(currentIndex - 1)}
          onNext={() => handleJump(currentIndex + 1)}
        />

        <div className={`${styles.paletteWrap} ${mobilePaletteOpen ? styles.paletteWrapOpen : ''}`}>
          <QuestionPalette
            questions={questions}
            currentIndex={currentIndex}
            onJump={handleJump}
          />
        </div>
      </main>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirm Examination Submission"
        subtitle="Please review your attempt summary before submitting."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={submitting}>
              Continue Exam
            </Button>
            <Button
              variant="success"
              loading={submitting}
              onClick={() => submitExamination('manual')}
            >
              Submit Exam
            </Button>
          </>
        }
      >
        <div className={styles.summaryGrid}>
          <div className={styles.summaryStat}>
            <strong>{questions.length}</strong>
            <span>Total Questions</span>
          </div>
          <div className={styles.summaryStat}>
            <strong>{answeredCount}</strong>
            <span>Answered Questions</span>
          </div>
          <div className={styles.summaryStat}>
            <strong>{unansweredCount}</strong>
            <span>Unanswered Questions</span>
          </div>
          <div className={styles.summaryStat}>
            <strong>{markedCount}</strong>
            <span>Marked for Review</span>
          </div>
        </div>
        <p style={{ margin: '10px 0 0', fontSize: '0.9rem', color: '#475569' }}>
          Once submitted, your answers will be locked and evaluated immediately. You cannot modify
          your responses afterward.
        </p>
      </Modal>

      {fullscreenSupported &&
        !isFullscreen &&
        !submitted &&
        !submitting &&
        workspace.status === 'in_progress' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="fullscreen-required-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1100,
            background: 'rgba(15, 23, 42, 0.86)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: 16,
              padding: 28,
              maxWidth: 460,
              width: '100%',
              textAlign: 'center',
              boxShadow: '0 20px 40px rgba(15, 23, 42, 0.25)',
            }}
          >
            <h2 id="fullscreen-required-title" style={{ margin: '0 0 8px', fontSize: '1.25rem' }}>
              Full-Screen Mode Required
            </h2>
            <p style={{ margin: '0 0 20px', color: '#475569', fontSize: '0.9375rem' }}>
              This examination must remain in full-screen mode until you submit your answers.
            </p>
            <Button size="lg" fullWidth onClick={enterFullscreen} leftIcon={<Maximize2 size={18} />}>
              Enter Full-Screen Mode
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
