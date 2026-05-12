'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { useAuthStore } from '@/store/authStore';
import { LeaderboardClient } from '@/features/leaderboard/LeaderboardClient';

export default function LeaderboardPage() {
  const router = useRouter();
  const { role, initialized } = useAuthStore();

  useEffect(() => {
    if (!initialized || !role) return;
    if (role === 'salesrep') router.replace('/hatch/learn/leaderboard');
  }, [initialized, role, router]);

  if (!initialized) {
    return (
      <ProtectedRoute>
        <AppShell enterpriseFrame>
          <div className="flex min-h-[40vh] flex-1 items-center justify-center text-sm text-muted-foreground">
            Loading…
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  if (role === 'salesrep') {
    return (
      <ProtectedRoute>
        <AppShell enterpriseFrame>
          <div className="flex min-h-[40vh] flex-1 items-center justify-center text-sm text-muted-foreground">
            Redirecting…
          </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <LeaderboardClient pageLayout="app" />
      </AppShell>
    </ProtectedRoute>
  );
}
