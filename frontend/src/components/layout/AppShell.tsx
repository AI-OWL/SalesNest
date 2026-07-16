'use client';

import * as React from 'react';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive';
import { cn } from '@/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import {
  companyDnaQueryKeys,
  companyDnaStaleMs,
  loadCompanyDnaWire,
  loadModuleSuggestions,
} from '@/lib/companyDnaQuery';
import { Sidebar } from './Sidebar';
import { CompanyDnaResumeStrip } from '@/components/company-dna/CompanyDnaResumeStrip';
import { RepHomeLearningResumeStrip } from '@/features/home/RepHomeLearningResumeStrip';
import { prefetchRepHomeCourseData } from '@/features/home/repHomeQueries';
import { AnalyticsDateRangeControl } from '@/components/analytics/AnalyticsDateRangeControl';
import { DEFAULT_ANALYTICS_DATE_RANGE } from '@/lib/analytics/analyticsDateRange';
import {
  prefetchAnalyticsOverview,
  prefetchAnalyticsSearchableMembers,
} from '@/lib/analytics/analyticsQuery';
import { SettingsModal } from '@/components/settings/SettingsModal';
import { HatchAdminFooter } from '@/components/hatch/HatchAdminFooter';
import { StreakAtRiskReminder } from '@/features/home/StreakAtRiskReminder';
import { useAuthStore } from '@/store/authStore';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { getLeaderboard, getTeamLeaderboard } from '@/features/gamification/api';
import { useGamificationStore } from '@/store/gamificationStore';
import { AppTourProvider } from '@/features/app-tour';
import { prefetchLibraryNav, prefetchWorkspaceNav } from '@/lib/nav/prefetchMainNav';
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

const DNA_PREFETCH_ROLES = ['admin'] as const;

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
  const { user } = useAuthStore();
  const role = useAuthRole();
  const immersiveHatchLearn = pathname ? hatchLearnIsImmersivePathname(pathname) : false;
  const isModuleEditor = Boolean(
    pathname && /^\/hatch\/admin\/course\/modules\//.test(pathname),
  );
  const suppressLearnerChrome = Boolean(pathname?.startsWith('/library'));
  const queryClient = useQueryClient();
  const { initialize, initialized } = useGamificationStore();
  const initRef = useRef(false);
  const navPrefetchRef = useRef(false);

  useEffect(() => {
    if (!user || initialized || initRef.current) return;
    initRef.current = true;
    initialize();
  }, [user, initialized, initialize]);

  // Warm main nav surfaces once per session — defer so login + destination page win first.
  useEffect(() => {
    const uid = user?.id;
    if (!uid || navPrefetchRef.current || role == null) return;
    navPrefetchRef.current = true;

    const run = () => {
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
        void prefetchRepHomeCourseData(queryClient, uid).catch(() => {
          /* home row handles errors */
        });
      }
      const lbLimit = 3;
      void queryClient.prefetchQuery({
        queryKey: ['gamification-leaderboard', uid, lbLimit, role],
        queryFn: () =>
          role === 'admin' || role === 'salesrep'
            ? getTeamLeaderboard(lbLimit)
            : getLeaderboard(lbLimit),
        staleTime: TRAINING_DASHBOARD_STALE_MS,
      });
      if (role === 'admin') {
        void prefetchAnalyticsOverview(queryClient, DEFAULT_ANALYTICS_DATE_RANGE).catch(() => {
          /* analytics page handles errors */
        });
        void prefetchAnalyticsSearchableMembers(queryClient).catch(() => {
          /* search handles errors */
        });
        prefetchLibraryNav();
        window.setTimeout(() => {
          prefetchWorkspaceNav();
        }, 1200);
      }
    };

    const schedule =
      typeof window !== 'undefined' && 'requestIdleCallback' in window
        ? (fn: () => void) => window.requestIdleCallback(fn, { timeout: 2000 })
        : (fn: () => void) => setTimeout(fn, 250);
    schedule(run);
  }, [user?.id, queryClient, role]);

  useEffect(() => {
    if (!user?.id || role == null || role === 'salesrep') return;
    if (!DNA_PREFETCH_ROLES.includes(role)) return;
    const run = () => {
      void Promise.all([
        queryClient.prefetchQuery({
          queryKey: companyDnaQueryKeys.workspace,
          queryFn: loadCompanyDnaWire,
          staleTime: companyDnaStaleMs,
        }),
        queryClient.prefetchQuery({
          queryKey: companyDnaQueryKeys.suggestions,
          queryFn: loadModuleSuggestions,
          staleTime: companyDnaStaleMs,
        }),
      ]).catch(() => {
        /* strip/page handle missing DNA or suggestions */
      });
    };
    const schedule =
      typeof window !== 'undefined' && 'requestIdleCallback' in window
        ? (fn: () => void) => window.requestIdleCallback(fn, { timeout: 3000 })
        : (fn: () => void) => setTimeout(fn, 500);
    schedule(run);
  }, [user?.id, role, queryClient]);

  /** Stable DOM for `children` so route changes do not remount the page tree when `enterpriseFrame` toggles. */
  const mainInner = (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col">{children}</div>
  );

  return (
    <div
      className={cn(
        'flex min-h-0 min-w-0 bg-[var(--bg)]',
        'h-[100dvh] max-h-[100dvh] overflow-hidden',
        enterpriseFrame && 'sn-app-shell sn-inner-app',
      )}
    >
      <Sidebar />
      <AppTourProvider />
      <SettingsModal />
      {!suppressLearnerChrome ? <StreakAtRiskReminder /> : null}
      <main
        className={cn(
          'relative flex min-h-0 min-w-0 flex-1 flex-col font-sans not-italic',
          enterpriseFrame
            ? 'overflow-hidden bg-[var(--bg)] text-[var(--t1)]'
            : 'sn-v3-scrollbar overflow-y-auto overflow-x-hidden bg-background text-foreground',
          !immersiveHatchLearn && !enterpriseFrame && 'pt-[calc(52px+env(safe-area-inset-top,0px))] md:pt-0',
          !immersiveHatchLearn && enterpriseFrame && 'pt-[calc(52px+env(safe-area-inset-top,0px))] md:pt-0',
        )}
      >
        <RepHomeLearningResumeStrip variant="banner" />
        <CompanyDnaResumeStrip variant="banner" />
        {mainInner}
        {enterpriseFrame && !isModuleEditor ? (
          <HatchAdminFooter />
        ) : null}
      </main>
    </div>
  );
}