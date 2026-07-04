'use client';

import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { RepHomeProgramsPage } from '@/features/home/RepHomeProgramsPage';
import { useAuthStore } from '@/store/authStore';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function HomeProgramsPage() {
  const router = useRouter();
  const { role, initialized } = useAuthStore();

  useEffect(() => {
    if (initialized && role && role !== 'salesrep') {
      router.replace('/home');
    }
  }, [initialized, role, router]);

  return (
    <ProtectedRoute>
      <AppShell>
        <RepHomeProgramsPage />
      </AppShell>
    </ProtectedRoute>
  );
}
