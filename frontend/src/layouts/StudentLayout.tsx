'use client';

import React from 'react';
import Link from 'next/link';
import { GraduationCap, History, SearchCheck, ShieldCheck, LogOut, LogIn } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/Button';
import styles from './StudentLayout.module.scss';

export function StudentLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();

  return (
    <div className={styles.shell}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className={`${styles.header} no-print`}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand}>
            <span className={styles.brandIcon} aria-hidden="true">
              <GraduationCap size={20} />
            </span>
            <span className={styles.brandText}>AssessPro</span>
          </Link>

          <nav className={styles.nav} aria-label="Main navigation">
            <Link href="/" className={styles.navLink}>
              Examinations
            </Link>
            <Link href="/results/lookup" className={styles.navLink}>
              <SearchCheck size={16} />
              <span>Result Lookup</span>
            </Link>
            {user?.role === 'student' && (
              <Link href="/student/results" className={styles.navLink}>
                <History size={16} />
                <span>My Results</span>
              </Link>
            )}
            {user?.role === 'admin' && (
              <Link href="/admin" className={styles.navLink}>
                <ShieldCheck size={16} />
                <span>Admin Console</span>
              </Link>
            )}
          </nav>

          <div className={styles.authActions}>
            {user ? (
              <>
                <span className={styles.userLabel}>{user.name}</span>
                <Button variant="outline" size="sm" onClick={logout} leftIcon={<LogOut size={15} />}>
                  Sign Out
                </Button>
              </>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="outline" size="sm" leftIcon={<LogIn size={15} />}>
                    Student Login
                  </Button>
                </Link>
                <Link href="/admin/login" className={styles.adminEntry}>
                  Admin Portal
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className={styles.main}>
        {children}
      </main>

      <footer className={`${styles.footer} no-print`}>
        <div className={styles.footerInner}>
          <span>AssessPro Online Examination & Assessment Platform</span>
          <span>Secure Server-Validated Testing Environment</span>
        </div>
      </footer>
    </div>
  );
}
