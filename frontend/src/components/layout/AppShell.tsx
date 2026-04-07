'use client';

import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Sidebar } from './Sidebar';
import { PageContainer } from './PageContainer';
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
  TRAINING_HUB_RECENT_SESSIONS_LIMIT,
} from '@/features/training/dashboardQuery';

/** Live voice session UI should stay edge-to-edge (no max-width gutter). */
function isLiveTrainingSessionPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return /^\/training\/[^/]+$/.test(pathname);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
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
      queryFn: () => fetchDashboardRecentSessionItems(TRAINING_HUB_RECENT_SESSIONS_LIMIT),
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
    <div className="min-h-screen bg-background flex">
      <Sidebar />
      <main className="flex-1 overflow-y-auto bg-background min-w-0 not-italic font-sans text-foreground">
        {isLiveTrainingSessionPath(pathname) ? (
          children
        ) : (
          <PageContainer className="min-h-0">{children}</PageContainer>
        )}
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