'use client';

import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive';
import { cn } from '@/lib/utils';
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

export type AppShellProps = {
  children: React.ReactNode;
  /**
   * Dashboard / operator group: main column stays `bg-background` full width (no `sn-v3-canvas` seam).
   * Horizontal rhythm comes from `SnHatchPageCanvas` / page chrome — avoid double inset here.
   */
  enterpriseFrame?: boolean;
};

export function AppShell({ children, enterpriseFrame }: AppShellProps) {
  const pathname = usePathname();
  const immersiveHatchLearn = pathname ? hatchLearnIsImmersivePathname(pathname) : false;
  const { user, role } = useAuthStore();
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
    if (role === 'salesrep') {
      void queryClient.prefetchQuery({
        queryKey: [...RECENT_TRAINING_SESSIONS_QUERY_PREFIX, uid],
        queryFn: () => fetchDashboardRecentSessionItems(TRAINING_HUB_COACH_SESSIONS_LIMIT),
        staleTime: RECENT_TRAINING_SESSIONS_STALE_MS,
      });
    }
    const lbLimit = 3;
    void queryClient.prefetchQuery({
      queryKey: ['gamification-leaderboard', uid, lbLimit],
      queryFn: () => getLeaderboard(lbLimit),
      staleTime: TRAINING_DASHBOARD_STALE_MS,
    });
  }, [user?.id, queryClient, role]);

  /** Enterprise: full-bleed column — no extra inset (avoids a dark “frame” from `sn-v3-canvas` vs `bg-background`). */
  const mainInner = enterpriseFrame ? (
    <div className="flex min-h-0 w-full flex-1 flex-col">{children}</div>
  ) : (
    children
  );

  return (
    <div
      className={cn(
        'flex min-w-0 bg-background',
        enterpriseFrame ? 'h-[100dvh] max-h-[100dvh] min-h-0' : 'min-h-screen',
      )}
    >
      <Sidebar />
      <SettingsModal />
      <main
        className={cn(
          'sn-v3-scrollbar flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto bg-background not-italic font-sans text-foreground',
          /* `sn-v3-canvas` uses `--bg-0`, darker than `bg-background` — with enterprise padding/max-width it looked like a black frame; keep one surface color. */
          !immersiveHatchLearn && !enterpriseFrame && 'pt-[calc(3.5rem+env(safe-area-inset-top,0px))] md:pt-0',
          !immersiveHatchLearn && enterpriseFrame && 'pt-[calc(3.5rem+env(safe-area-inset-top,0px))] md:pt-0',
        )}
      >
        {mainInner}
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