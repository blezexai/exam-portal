'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { StudentLayout } from '@/layouts/StudentLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { ApiError } from '@/services/apiClient';

export default function StudentLoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(email, password);
      showToast('Signed in successfully.', 'success');
      router.push(user.role === 'admin' ? '/admin' : '/student/results');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Login failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <StudentLayout>
      <div style={{ maxWidth: 440, margin: '28px auto' }}>
        <Card padding="lg">
          <CardHeader title="Student Sign In" subtitle="Access your exam history and registered assessments." />
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Input
              label="Email Address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="Password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button type="submit" size="lg" loading={loading} leftIcon={<LogIn size={17} />}>
              Sign In
            </Button>
          </form>
          <p style={{ marginTop: 18, fontSize: '0.875rem', color: '#475569', textAlign: 'center' }}>
            New candidate?{' '}
            <Link href="/register" style={{ color: '#2563eb', fontWeight: 600 }}>
              Create a student account
            </Link>
          </p>
        </Card>
      </div>
    </StudentLayout>
  );
}
