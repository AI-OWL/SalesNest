'use client';

import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Sidebar } from './Sidebar';
import { SettingsModal } from '@/components/settings/SettingsModal';
import { useAuthStore } from '@/store/authStore';
import { getLeaderboard } from '@/features/gamification/api';
import { useGamificationStore } from '@/store/gamificationStore';
import { StreakEndingModal } from '@/components/gamification/StreakEndingModal';
import { fetchDashboardRecentSessionItems } from '@/features/training/DashboardRecentSessions';
import { fetchTrainingSessionsList } from '@/features/training/fetchTrainingSessionsList';
import { getTrainingDashboard } from '@/features/training/api';
import {
  trainingDashboardQueryKey,
  TRAINING_DASHBOARD_STALE_MS,
  trainingSessionsListQueryKey,
  TRAINING_SESSIONS_LIST_STALE_MS,
  RECENT_TRAINING_SESSIONS_QUERY_PREFIX,
  RECENT_TRAINING_SESSIONS_STALE_MS,
  TRAINING_HUB_COACH_SESSIONS_LIMIT,
} from '@/features/training/dashboardQuery';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const { initialize, initialized, summary } = useGamificationStore();
  const [streakModalOpen, setStreakModalOpen] = useState(false);
  const initRef = useRef(false);

  useEffect(() => {
    if (!user || initialized || initRef.current) return;
    initRef.current = true;
    initialize();
  }, [user, initialized, initialize]);

  // Warm main nav surfaces so route changes reuse cache (no refetch while stale).
  useEffect(() => {
    const uid = user?.id;
    if (!uid) return;
    const common = { staleTime: TRAINING_DASHBOARD_STALE_MS } as const;
    void queryClient.prefetchQuery({
      queryKey: trainingDashboardQueryKey(uid),
      queryFn: ({ signal }) => getTrainingDashboard(signal),
      ...common,
    });
    void queryClient.prefetchQuery({
      queryKey: trainingSessionsListQueryKey(uid),
      queryFn: ({ signal }) => fetchTrainingSessionsList(signal),
      staleTime: TRAINING_SESSIONS_LIST_STALE_MS,
    });
    void queryClient.prefetchQuery({
      queryKey: [...RECENT_TRAINING_SESSIONS_QUERY_PREFIX, uid],
      queryFn: () => fetchDashboardRecentSessionItems(TRAINING_HUB_COACH_SESSIONS_LIMIT),
      staleTime: RECENT_TRAINING_SESSIONS_STALE_MS,
    });
    const lbLimit = 3;
    void queryClient.prefetchQuery({
      queryKey: ['gamification-leaderboard', uid, lbLimit],
      queryFn: () => getLeaderboard(lbLimit),
      staleTime: TRAINING_DASHBOARD_STALE_MS,
    });
  }, [user?.id, queryClient]);

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <SettingsModal />
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background min-w-0 not-italic font-sans text-foreground">
        {children}
      </main>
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