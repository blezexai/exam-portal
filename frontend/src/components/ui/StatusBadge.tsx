import React from 'react';
import styles from './StatusBadge.module.scss';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'purple';

const STATUS_TONE_MAP: Record<string, BadgeTone> = {
  published: 'success',
  active: 'success',
  passed: 'success',
  easy: 'success',
  submitted: 'info',
  scheduled: 'info',
  medium: 'warning',
  draft: 'warning',
  in_progress: 'info',
  inactive: 'neutral',
  closed: 'neutral',
  archived: 'neutral',
  hard: 'danger',
  failed: 'danger',
  suspended: 'danger',
  expired: 'danger',
};

export function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone?: BadgeTone;
}) {
  const resolvedTone = tone || STATUS_TONE_MAP[label.toLowerCase()] || 'neutral';
  return <span className={`${styles.badge} ${styles[resolvedTone]}`}>{label}</span>;
}
