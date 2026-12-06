'use client';

import React from 'react';
import Link from 'next/link';
import { Lock, Home } from 'lucide-react';
import { StudentLayout } from '@/layouts/StudentLayout';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';

export default function ResultLookupDisabledPage() {
  return (
    <StudentLayout>
      <div style={{ maxWidth: 560, margin: '36px auto' }}>
        <EmptyState
          title="Results Are Restricted to Administrators"
          description="Candidate examination results are reviewed internally and are only accessible from the administration portal."
          icon={<Lock size={28} />}
          action={
            <Link href="/">
              <Button leftIcon={<Home size={16} />}>Back to Examinations</Button>
            </Link>
          }
        />
      </div>
    </StudentLayout>
  );
}
