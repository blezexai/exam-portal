import React from 'react';
import { Inbox } from 'lucide-react';
import styles from './States.module.scss';

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className={styles.emptyState}>
      <div className={styles.emptyIcon} aria-hidden="true">
        {icon || <Inbox size={28} />}
      </div>
      <h3 className={styles.emptyTitle}>{title}</h3>
      {description && <p className={styles.emptyDesc}>{description}</p>}
      {action && <div className={styles.emptyAction}>{action}</div>}
    </div>
  );
}

export function LoadingState({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className={styles.loadingState} role="status" aria-live="polite">
      <div className={styles.spinner} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
