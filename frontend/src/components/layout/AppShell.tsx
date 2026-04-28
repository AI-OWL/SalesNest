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
  /** Operator module library: no learner gamification overlays (Section 15). */
  const suppressLearnerChrome = Boolean(pathname?.startsWith('/library'));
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

  /** Sales rep theme blue (#3B82F6) — globals `.sn-salesrep-theme`; portaled UI inherits from <html>. */
  useEffect(() => {
    const root = document.documentElement;
    if (role === 'salesrep') root.classList.add('sn-salesrep-theme');
    else root.classList.remove('sn-salesrep-theme');
    return () => root.classList.remove('sn-salesrep-theme');
  }, [role]);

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
        'flex min-w-0 bg-[var(--bg)]',
        enterpriseFrame && 'sn-app-shell sn-inner-app h-[100dvh] max-h-[100dvh] min-h-0 overflow-hidden',
        !enterpriseFrame && 'min-h-screen',
      )}
    >
      <Sidebar />
      <SettingsModal />
      <main
        className={cn(
          'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden font-sans not-italic',
          enterpriseFrame ? 'bg-[var(--bg)] text-[var(--t1)]' : 'sn-v3-scrollbar overflow-y-auto overflow-x-hidden bg-background text-foreground',
          !immersiveHatchLearn && !enterpriseFrame && 'pt-[calc(52px+env(safe-area-inset-top,0px))] md:pt-0',
          !immersiveHatchLearn && enterpriseFrame && 'pt-[calc(52px+env(safe-area-inset-top,0px))] md:pt-0',
        )}
      >
        {mainInner}
      </main>
      {initialized && summary && !suppressLearnerChrome && (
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