'use client';

import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Sidebar } from './Sidebar';
import { MainContentPane } from './MainContentPane';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { StreakEndingModal } from '@/components/gamification/StreakEndingModal';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuthStore();
  const { initialize, initialized, summary } = useGamificationStore();
  const [streakModalOpen, setStreakModalOpen] = useState(false);
  const initRef = useRef(false);

  useEffect(() => {
    if (!user || initialized || initRef.current) return;
    initRef.current = true;
    initialize();
  }, [user, initialized, initialize]);

  return (
    <div className="min-h-screen bg-background flex">
      <Sidebar />
      <MainContentPane>{children}</MainContentPane>
      {initialized && summary && (
        <StreakEndingModal
          streakEndsAt={summary.streak_ends_at ?? null}
          streakCurrent={summary.streak_current ?? 0}
          open={streakModalOpen}
          onOpenChange={setStreakModalOpen}
        />
      )}
    </div>
  );
}