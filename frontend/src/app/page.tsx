'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Clock,
  HelpCircle,
  Award,
  CheckCircle2,
  ArrowRight,
  ShieldAlert,
  Calendar,
  BookOpen,
} from 'lucide-react';
import { StudentLayout } from '@/layouts/StudentLayout';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, LoadingState } from '@/components/ui/EmptyState';
import { PublicExam } from '@/types';
import { apiRequest } from '@/services/apiClient';
import { formatDateTime } from '@/utils/format';
import styles from './LandingPage.module.scss';

export default function PublicLandingPage() {
  const [exams, setExams] = useState<PublicExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<PublicExam[]>('/exams')
      .then((res) => setExams(res.data || []))
      .catch((err) => setError(err.message || 'Failed to load examinations.'))
      .finally(() => setLoading(false));
  }, []);

  const featured = exams[0];

  return (
    <StudentLayout>
      <section className={styles.hero}>
        <div className={styles.heroBadge}>Online Examination & Assessment Portal</div>
        <h1 className={styles.heroTitle}>Demonstrate Your Knowledge with Confidence</h1>
        <p className={styles.heroSubtitle}>
          Secure, server-timed online assessments with instant evaluation, transparent scoring, and
          accessible distraction-free testing.
        </p>
      </section>

      {loading ? (
        <LoadingState message="Loading available examinations..." />
      ) : error ? (
        <EmptyState
          title="Unable to Load Examinations"
          description={error}
          icon={<ShieldAlert size={28} />}
        />
      ) : exams.length === 0 ? (
        <EmptyState
          title="Currently, no examinations are available. Please check back later."
          description="Published examinations will appear here once they open for candidates."
          icon={<BookOpen size={28} />}
        />
      ) : (
        <div className={styles.content}>
          {featured && (
            <Card className={styles.featuredCard} padding="lg">
              <div className={styles.featuredTop}>
                <div>
                  <div className={styles.metaRow}>
                    <StatusBadge label={featured.category} tone="info" />
                    <StatusBadge label="Open Now" tone="success" />
                  </div>
                  <h2 className={styles.featuredTitle}>{featured.title}</h2>
                  <p className={styles.featuredDesc}>{featured.description}</p>
                </div>
                <Link href={`/exams/${featured._id}`}>
                  <Button size="lg">
                    Start Exam <ArrowRight size={18} />
                  </Button>
                </Link>
              </div>

              <div className={styles.statsGrid}>
                <div className={styles.statBox}>
                  <HelpCircle size={18} className={styles.statIcon} />
                  <div>
                    <span className={styles.statLabel}>Total Questions</span>
                    <strong className={styles.statVal}>{featured.totalQuestions} MCQs</strong>
                  </div>
                </div>
                <div className={styles.statBox}>
                  <Award size={18} className={styles.statIcon} />
                  <div>
                    <span className={styles.statLabel}>Total Marks</span>
                    <strong className={styles.statVal}>{featured.totalMarks} Marks</strong>
                  </div>
                </div>
                <div className={styles.statBox}>
                  <Clock size={18} className={styles.statIcon} />
                  <div>
                    <span className={styles.statLabel}>Duration</span>
                    <strong className={styles.statVal}>{featured.durationMinutes} Minutes</strong>
                  </div>
                </div>
                <div className={styles.statBox}>
                  <CheckCircle2 size={18} className={styles.statIcon} />
                  <div>
                    <span className={styles.statLabel}>Passing Score</span>
                    <strong className={styles.statVal}>{featured.passingMarks} Marks</strong>
                  </div>
                </div>
              </div>

              <div className={styles.previewColumns}>
                <div className={styles.previewBox}>
                  <h3>Examination Instructions Preview</h3>
                  <p className={styles.instructionsPreview}>{featured.instructions}</p>
                </div>
                <div className={styles.previewBox}>
                  <h3>Eligibility & Exam Rules</h3>
                  <ul className={styles.rulesList}>
                    {featured.eligibility && <li>{featured.eligibility}</li>}
                    <li>Maximum attempts allowed: {featured.maxAttempts}</li>
                    <li>
                      Negative marking:{' '}
                      {featured.settings.negativeMarkingEnabled
                        ? `Yes (-${featured.settings.negativeMarksPerQuestion} per wrong answer)`
                        : 'No negative marking'}
                    </li>
                    {featured.endDate && (
                      <li>
                        <Calendar size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                        Available until: {formatDateTime(featured.endDate)}
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            </Card>
          )}

          {exams.length > 1 && (
            <section className={styles.moreSection} aria-labelledby="all-exams-heading">
              <h2 id="all-exams-heading" className={styles.sectionHeading}>
                All Available Examinations
              </h2>
              <div className={styles.examGrid}>
                {exams.map((exam) => (
                  <Card key={exam._id} className={styles.examCard}>
                    <div className={styles.cardHeader}>
                      <StatusBadge label={exam.category} tone="info" />
                      <span className={styles.durationTag}>{exam.durationMinutes} min</span>
                    </div>
                    <h3 className={styles.cardTitle}>{exam.title}</h3>
                    <p className={styles.cardDesc}>{exam.description}</p>
                    <div className={styles.cardMeta}>
                      <span>{exam.totalQuestions} Questions</span>
                      <span>{exam.totalMarks} Marks</span>
                      <span>Pass: {exam.passingMarks}</span>
                    </div>
                    <Link href={`/exams/${exam._id}`}>
                      <Button fullWidth variant="outline">
                        Register & Start <ArrowRight size={16} />
                      </Button>
                    </Link>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </StudentLayout>
  );
}
