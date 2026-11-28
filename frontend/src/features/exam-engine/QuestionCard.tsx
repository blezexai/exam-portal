'use client';

import React from 'react';
import { Flag, Eraser, ChevronLeft, ChevronRight } from 'lucide-react';
import { AttemptQuestion, OptionKey } from '@/types';
import { Button } from '@/components/ui/Button';
import styles from './ExamWorkspace.module.scss';

export function QuestionCard({
  question,
  totalQuestions,
  allowReview,
  allowBackNavigation,
  isFirst,
  isLast,
  saving,
  onSelectOption,
  onClearAnswer,
  onToggleReview,
  onPrev,
  onNext,
}: {
  question: AttemptQuestion;
  totalQuestions: number;
  allowReview: boolean;
  allowBackNavigation: boolean;
  isFirst: boolean;
  isLast: boolean;
  saving: boolean;
  onSelectOption: (key: OptionKey) => void;
  onClearAnswer: () => void;
  onToggleReview: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <section className={styles.questionCard} aria-labelledby="question-heading">
      <div className={styles.questionMeta}>
        <div className={styles.questionNumber}>
          Question {question.index + 1} of {totalQuestions}
        </div>
        <div className={styles.questionBadges}>
          <span className={styles.marksPill}>
            {question.marks} {question.marks === 1 ? 'Mark' : 'Marks'}
          </span>
          {saving && <span className={styles.savingPill}>Saving...</span>}
          {!saving && <span className={styles.savedPill}>Saved</span>}
        </div>
      </div>

      <h2 id="question-heading" className={styles.questionText}>
        {question.questionText}
      </h2>

      {question.imageUrl && (
        <div className={styles.imageWrap}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={question.imageUrl}
            alt={`Illustration for question ${question.index + 1}`}
            className={styles.questionImage}
          />
        </div>
      )}

      <div
        className={styles.optionsList}
        role="radiogroup"
        aria-label={`Answer options for question ${question.index + 1}`}
      >
        {question.options.map((opt) => {
          const selected = question.selectedAnswer === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onSelectOption(opt.key)}
              className={`${styles.optionBtn} ${selected ? styles.optionSelected : ''}`}
            >
              <span className={styles.optionKey}>{opt.key}</span>
              <span className={styles.optionText}>{opt.text}</span>
            </button>
          );
        })}
      </div>

      <div className={styles.questionActions}>
        <div className={styles.secondaryActions}>
          <Button
            variant="outline"
            size="sm"
            onClick={onClearAnswer}
            disabled={!question.selectedAnswer}
            leftIcon={<Eraser size={15} />}
          >
            Clear Answer
          </Button>
          {allowReview && (
            <Button
              variant={question.markedForReview ? 'secondary' : 'outline'}
              size="sm"
              onClick={onToggleReview}
              leftIcon={<Flag size={15} />}
            >
              {question.markedForReview ? 'Unmark Review' : 'Mark for Review'}
            </Button>
          )}
        </div>

        <div className={styles.navActions}>
          {allowBackNavigation && (
            <Button
              variant="outline"
              onClick={onPrev}
              disabled={isFirst}
              leftIcon={<ChevronLeft size={16} />}
            >
              Previous
            </Button>
          )}
          <Button
            variant="primary"
            onClick={onNext}
            disabled={isLast}
          >
            Next <ChevronRight size={16} />
          </Button>
        </div>
      </div>
    </section>
  );
}
