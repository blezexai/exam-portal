'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ShieldCheck, ArrowRight } from 'lucide-react';
import { StudentLayout } from '@/layouts/StudentLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { EmptyState, LoadingState } from '@/components/ui/EmptyState';
import { PublicExam } from '@/types';
import { apiRequest, ApiError } from '@/services/apiClient';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import styles from './ExamFlow.module.scss';

export default function ExamRegistrationPage() {
  const { examId } = useParams<{ examId: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [exam, setExam] = useState<PublicExam | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [studentIdCode, setStudentIdCode] = useState('');
  const [institution, setInstitution] = useState('');
  const [customFields, setCustomFields] = useState<Record<string, string>>({});
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (user && user.role === 'student') {
      setFullName((prev) => prev || user.name || '');
      setEmail((prev) => prev || user.email || '');
      setPhone((prev) => prev || user.phone || '');
      setStudentIdCode((prev) => prev || user.studentIdCode || '');
      setInstitution((prev) => prev || user.institution || '');
    }
  }, [user]);

  useEffect(() => {
    apiRequest<PublicExam>(`/exams/${examId}`)
      .then((res) => setExam(res.data))
      .catch((err) => setErrorMsg(err.message || 'Examination is unavailable.'))
      .finally(() => setLoading(false));
  }, [examId]);

  const validateForm = () => {
    const errs: Record<string, string> = {};
    if (fullName.trim().length < 2) errs.fullName = 'Please enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Please enter a valid email address.';
    }
    if (!/^[+]?[\d\s\-()]{7,20}$/.test(phone.trim())) {
      errs.phone = 'Please enter a valid mobile number (7-20 digits).';
    }
    if (exam?.registrationConfig?.requireStudentId && !studentIdCode.trim()) {
      errs.studentIdCode = 'Student ID is required for this examination.';
    }
    if (exam?.registrationConfig?.requireInstitution && !institution.trim()) {
      errs.institution = 'College / Institution is required for this examination.';
    }
    for (const cf of exam?.registrationConfig?.customFields || []) {
      if (cf.required && !customFields[cf.name]?.trim()) {
        errs[`cf_${cf.name}`] = `${cf.label} is required.`;
      }
    }
    if (!acceptedPrivacy) {
      errs.acceptedPrivacy = 'Please accept the privacy notice to continue.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exam || !validateForm()) return;

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        registrationToken: string;
        hasActiveAttempt: boolean;
        activeAttemptId?: string;
      }>(`/exams/${exam._id}/register`, {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          studentIdCode: studentIdCode.trim(),
          institution: institution.trim(),
          customFields,
          acceptedPrivacy,
        }),
      });

      window.sessionStorage.setItem(`exam_reg_${exam._id}`, res.data.registrationToken);

      if (res.data.hasActiveAttempt) {
        showToast('Active attempt found. Redirecting to resume your exam.', 'info');
      } else {
        showToast('Registration saved. Please review the instructions.', 'success');
      }

      router.push(`/exams/${exam._id}/instructions`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Registration failed.';
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StudentLayout>
      <div className={styles.narrowWrap}>
        <Link href="/" className={styles.backLink}>
          <ArrowLeft size={16} /> Back to Examinations
        </Link>

        {loading ? (
          <LoadingState message="Loading examination details..." />
        ) : errorMsg || !exam ? (
          <EmptyState title="Examination Unavailable" description={errorMsg || 'Not found.'} />
        ) : exam.registrationConfig?.requireLogin && !user ? (
          <Card padding="lg">
            <CardHeader
              title={exam.title}
              subtitle="Student account authentication is required to take this examination."
            />
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link href="/login">
                <Button>Student Login</Button>
              </Link>
              <Link href="/register">
                <Button variant="outline">Create Student Account</Button>
              </Link>
            </div>
          </Card>
        ) : (
          <Card padding="lg">
            <CardHeader
              title="Candidate Registration"
              subtitle={`${exam.title} • ${exam.totalQuestions} Questions • ${exam.durationMinutes} Minutes`}
            />

            <form onSubmit={handleSubmit} className={styles.form} noValidate>
              <div className={styles.twoCol}>
                <Input
                  label="Full Name"
                  required
                  placeholder="Enter your full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  error={fieldErrors.fullName}
                />
                <Input
                  label="Email Address"
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={fieldErrors.email}
                />
              </div>

              <div className={styles.twoCol}>
                <Input
                  label="Mobile Number"
                  type="tel"
                  required
                  placeholder="+1 555 123 4567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  error={fieldErrors.phone}
                />
                <Input
                  label="Student ID"
                  required={exam.registrationConfig?.requireStudentId}
                  placeholder={exam.registrationConfig?.requireStudentId ? 'Required' : 'Optional'}
                  value={studentIdCode}
                  onChange={(e) => setStudentIdCode(e.target.value)}
                  error={fieldErrors.studentIdCode}
                />
              </div>

              <Input
                label="College / Institution"
                required={exam.registrationConfig?.requireInstitution}
                placeholder={exam.registrationConfig?.requireInstitution ? 'Required' : 'Optional'}
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                error={fieldErrors.institution}
              />

              {(exam.registrationConfig?.customFields || []).map((cf) =>
                cf.type === 'select' ? (
                  <Select
                    key={cf.name}
                    label={cf.label}
                    required={cf.required}
                    value={customFields[cf.name] || ''}
                    onChange={(e) =>
                      setCustomFields((prev) => ({ ...prev, [cf.name]: e.target.value }))
                    }
                    error={fieldErrors[`cf_${cf.name}`]}
                    options={[
                      { value: '', label: `Select ${cf.label}` },
                      ...(cf.options || []).map((o) => ({ value: o, label: o })),
                    ]}
                  />
                ) : (
                  <Input
                    key={cf.name}
                    label={cf.label}
                    type={cf.type === 'number' ? 'number' : 'text'}
                    required={cf.required}
                    value={customFields[cf.name] || ''}
                    onChange={(e) =>
                      setCustomFields((prev) => ({ ...prev, [cf.name]: e.target.value }))
                    }
                    error={fieldErrors[`cf_${cf.name}`]}
                  />
                )
              )}

              <div className={styles.privacyBox}>
                <ShieldCheck size={18} className={styles.privacyIcon} />
                <p>
                  <strong>Privacy Notice:</strong> Your personal details are recorded solely to
                  verify examination eligibility, administer this assessment, and associate your
                  results accurately.
                </p>
              </div>

              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={acceptedPrivacy}
                  onChange={(e) => setAcceptedPrivacy(e.target.checked)}
                />
                <span>I confirm my details are accurate and accept the privacy notice.</span>
              </label>
              {fieldErrors.acceptedPrivacy && (
                <span className={styles.errorInline} role="alert">
                  {fieldErrors.acceptedPrivacy}
                </span>
              )}

              <div className={styles.formFooter}>
                <Button type="submit" size="lg" loading={submitting}>
                  Continue to Instructions <ArrowRight size={17} />
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </StudentLayout>
  );
}
