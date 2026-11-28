'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';
import { formatDurationSeconds } from '@/utils/format';
import styles from './ExamWorkspace.module.scss';

export function ExamTimer({
  initialRemainingSeconds,
  serverDeadlineIso,
  serverNowIso,
  onExpire,
}: {
  initialRemainingSeconds: number;
  serverDeadlineIso: string;
  serverNowIso: string;
  onExpire: () => void;
}) {
  const [remaining, setRemaining] = useState(initialRemainingSeconds);
  const expiredFiredRef = useRef(false);
  const offsetMsRef = useRef<number>(new Date(serverNowIso).getTime() - Date.now());

  useEffect(() => {
    offsetMsRef.current = new Date(serverNowIso).getTime() - Date.now();
    setRemaining(initialRemainingSeconds);
  }, [initialRemainingSeconds, serverNowIso]);

  useEffect(() => {
    const deadlineMs = new Date(serverDeadlineIso).getTime();

    const tick = () => {
      const estimatedServerNow = Date.now() + offsetMsRef.current;
      const secs = Math.max(0, Math.floor((deadlineMs - estimatedServerNow) / 1000));
      setRemaining(secs);
      if (secs <= 0 && !expiredFiredRef.current) {
        expiredFiredRef.current = true;
        onExpire();
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [serverDeadlineIso, onExpire]);

  const isCritical = remaining <= 60;
  const isWarning = !isCritical && remaining <= 300;

  return (
    <div className={styles.timerGroup}>
      <div
        className={`${styles.timerBadge} ${
          isCritical ? styles.timerCritical : isWarning ? styles.timerWarning : ''
        }`}
        aria-label={`Remaining time: ${formatDurationSeconds(remaining)}`}
      >
        {isCritical ? <AlertTriangle size={16} /> : <Clock size={16} />}
        <span className={styles.timerDigits}>{formatDurationSeconds(remaining)}</span>
      </div>
      {/* Screen reader gentle milestone announcement only at 5m and 1m */}
      <span className="sr-only" role="status" aria-live="polite">
        {remaining === 300
          ? '5 minutes remaining in the examination.'
          : remaining === 60
          ? '1 minute remaining in the examination.'
          : ''}
      </span>
    </div>
  );
}
