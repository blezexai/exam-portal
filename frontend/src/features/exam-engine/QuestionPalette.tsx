'use client';

import React from 'react';
import { AnswerPaletteStatus, AttemptQuestion } from '@/types';
import styles from './ExamWorkspace.module.scss';

const STATUS_LABELS: Record<AnswerPaletteStatus, string> = {
  not_visited: 'Not Visited',
  visited_unanswered: 'Unanswered',
  answered: 'Answered',
  marked_for_review: 'Marked for Review',
  answered_and_marked: 'Answered & Marked',
};

export function QuestionPalette({
  questions,
  currentIndex,
  onJump,
}: {
  questions: AttemptQuestion[];
  currentIndex: number;
  onJump: (idx: number) => void;
}) {
  const counts = questions.reduce(
    (acc, q) => {
      acc[q.paletteStatus] = (acc[q.paletteStatus] || 0) + 1;
      return acc;
    },
    {} as Record<AnswerPaletteStatus, number>
  );

  return (
    <aside className={styles.palettePanel} aria-label="Question Palette">
      <div className={styles.paletteHeader}>
        <h3 className={styles.paletteTitle}>Question Palette</h3>
        <span className={styles.paletteProgress}>
          {(counts.answered || 0) + (counts.answered_and_marked || 0)}/{questions.length} Answered
        </span>
      </div>

      <div className={styles.paletteGrid}>
        {questions.map((q) => {
          const isCurrent = q.index === currentIndex;
          return (
            <button
              key={q.questionId}
              type="button"
              onClick={() => onJump(q.index)}
              aria-label={`Question ${q.index + 1}, ${STATUS_LABELS[q.paletteStatus]}${
                isCurrent ? ', current' : ''
              }`}
              aria-current={isCurrent ? 'step' : undefined}
              className={`${styles.paletteTile} ${styles[`tile_${q.paletteStatus}`]} ${
                isCurrent ? styles.tileCurrent : ''
              }`}
            >
              {q.index + 1}
            </button>
          );
        })}
      </div>

      <div className={styles.paletteLegend}>
        <div className={styles.legendItem}>
          <span className={`${styles.legendDot} ${styles.tile_answered}`} />
          <span>Answered ({counts.answered || 0})</span>
        </div>
        <div className={styles.legendItem}>
          <span className={`${styles.legendDot} ${styles.tile_visited_unanswered}`} />
          <span>Unanswered ({counts.visited_unanswered || 0})</span>
        </div>
        <div className={styles.legendItem}>
          <span className={`${styles.legendDot} ${styles.tile_marked_for_review}`} />
          <span>Marked ({counts.marked_for_review || 0})</span>
        </div>
        <div className={styles.legendItem}>
          <span className={`${styles.legendDot} ${styles.tile_answered_and_marked}`} />
          <span>Answered & Marked ({counts.answered_and_marked || 0})</span>
        </div>
        <div className={styles.legendItem}>
          <span className={`${styles.legendDot} ${styles.tile_not_visited}`} />
          <span>Not Visited ({counts.not_visited || 0})</span>
        </div>
      </div>
    </aside>
  );
}
