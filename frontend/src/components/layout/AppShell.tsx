'use client';

import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive';
import { cn } from '@/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import { Sidebar } from './Sidebar';
import { CompanyDnaResumeStrip } from '@/components/company-dna/CompanyDnaResumeStrip';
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
import { ConditionalAppLegalDisclaimer } from '@/components/layout/ConditionalAppLegalDisclaimer';
import { DashboardAppFooter } from '@/components/dashboard/DashboardAppFooter';
import { pathnameUsesAppShellDashboardFooter } from '@/components/layout/pathnameUsesAppShellDashboardFooter';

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

  const shellShowsDashboardFooterRail = pathname ? pathnameUsesAppShellDashboardFooter(pathname) : false;

  /** Single scroll column: footer follows page content — visible only after scrolling to the bottom. */
  const mainInner = (
    <div
      className={cn(
        'flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-y-auto overflow-x-hidden pb-[env(safe-area-inset-bottom,0px)] sn-v3-scrollbar',
        enterpriseFrame ? 'bg-[var(--bg)] text-[color:var(--t1)]' : 'bg-background text-foreground',
      )}
    >
      {children}
      {shellShowsDashboardFooterRail ? <DashboardAppFooter /> : null}
      {!shellShowsDashboardFooterRail ? <ConditionalAppLegalDisclaimer /> : null}
    </div>
  );

  return (
    <div
      className={cn(
        // Viewport-height shell so the main column owns one vertical scroll surface (footer at end of content).
        'flex min-h-0 h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-[var(--bg)]',
        enterpriseFrame && 'sn-app-shell sn-inner-app',
      )}
    >
      <Sidebar />
      <SettingsModal />
      <main
        className={cn(
          'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden font-sans not-italic',
          enterpriseFrame
            ? 'bg-[var(--bg)] text-[var(--t1)]'
            : 'bg-background text-foreground',
          !immersiveHatchLearn && !enterpriseFrame && 'pt-[calc(52px+env(safe-area-inset-top,0px))] md:pt-0',
          !immersiveHatchLearn && enterpriseFrame && 'pt-[calc(52px+env(safe-area-inset-top,0px))] md:pt-0',
        )}
      >
        <CompanyDnaResumeStrip sticky={!enterpriseFrame} />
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