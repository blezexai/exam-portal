'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { StudentLayout } from '@/layouts/StudentLayout';
import { Card, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { apiRequest, ApiError } from '@/services/apiClient';
import { StudentResultView } from '@/types';
import { useToast } from '@/hooks/useToast';

export default function ResultLookupPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [resultCode, setResultCode] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest<StudentResultView>('/results/lookup', {
        method: 'POST',
        body: JSON.stringify({ resultCode: resultCode.trim(), email: email.trim() }),
      });
      // Redirect or display directly — since lookup validated email+code, let's render inline or store lookup result
      window.sessionStorage.setItem(`lookup_result_${res.data.id}`, JSON.stringify(res.data));
      showToast('Result verified!', 'success');
      router.push(`/results/lookup/view?id=${res.data.id}`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Result not found.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <StudentLayout>
      <div style={{ maxWidth: 540, margin: '20px auto' }}>
        <Card padding="lg">
          <CardHeader
            title="Examination Result Lookup"
            subtitle="Enter your Result ID and registered email address to view your official examination summary."
          />
          <form onSubmit={handleLookup} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Input
              label="Result ID"
              required
              placeholder="e.g., RES-2026-A1B2C3D4"
              value={resultCode}
              onChange={(e) => setResultCode(e.target.value)}
            />
            <Input
              label="Registered Email Address"
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button type="submit" size="lg" loading={loading} leftIcon={<Search size={17} />}>
              Find My Result
            </Button>
          </form>
        </Card>
      </div>
    </StudentLayout>
  );
}
