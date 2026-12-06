'use client';

import React from 'react';
import styles from './StudentLayout.module.scss';

export function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.shell}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <main id="main-content" className={styles.main}>
        {children}
      </main>
    </div>
  );
}
