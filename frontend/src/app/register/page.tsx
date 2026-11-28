'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { StudentLayout } from '@/layouts/StudentLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { ApiError } from '@/services/apiClient';

export default function StudentRegisterPage() {
  const { registerStudent } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [studentIdCode, setStudentIdCode] = useState('');
  const [institution, setInstitution] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await registerStudent({ name, email, phone, password, studentIdCode, institution });
      showToast('Student account created.', 'success');
      router.push('/');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Registration failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <StudentLayout>
      <div style={{ maxWidth: 520, margin: '20px auto' }}>
        <Card padding="lg">
          <CardHeader title="Create Student Account" subtitle="Save your examination history in one place." />
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Input label="Full Name" required value={name} onChange={(e) => setName(e.target.value)} />
            <Input label="Email Address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="Mobile Number" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input
              label="Password"
              type="password"
              required
              helperText="Minimum 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Input label="Student ID (Optional)" value={studentIdCode} onChange={(e) => setStudentIdCode(e.target.value)} />
            <Input label="College / Institution (Optional)" value={institution} onChange={(e) => setInstitution(e.target.value)} />
            <Button type="submit" size="lg" loading={loading} leftIcon={<UserPlus size={17} />}>
              Create Account
            </Button>
          </form>
          <p style={{ marginTop: 18, fontSize: '0.875rem', color: '#475569', textAlign: 'center' }}>
            Already registered?{' '}
            <Link href="/login" style={{ color: '#2563eb', fontWeight: 600 }}>
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </StudentLayout>
  );
}
