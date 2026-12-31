'use client';

import * as React from 'react';
import { Suspense, useEffect, useRef } from 'react';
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
import { AdminShell, useAdminRedirect } from '@/features/admin-portal/AdminShell';
import { findNav } from '@/features/admin-portal/nav';
import { isAdminPath, isNewAdminPage, legacyPath } from '@/features/admin-portal/routes';
import {
  WorkspaceTopBar,
  WorkspaceTopBarProvider,
  useInsideWorkspaceTopBar,
  workspacePageLabel,
} from './WorkspaceTopBar';
import { CompanyDnaResumeStrip } from '@/components/company-dna/CompanyDnaResumeStrip';
import { RepHomeLearningResumeStrip } from '@/features/home/RepHomeLearningResumeStrip';
import { prefetchRepHomeCourseData } from '@/features/home/repHomeQueries';
import { SettingsModal } from '@/components/settings/SettingsModal';
import { HatchAdminFooter } from '@/components/hatch/HatchAdminFooter';
import { StreakAtRiskReminder } from '@/features/home/StreakAtRiskReminder';
import { WarmupModal } from '@/components/practice/WarmupModal';
import dynamic from 'next/dynamic';
import { useAuthStore } from '@/store/authStore';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { useGamificationStore } from '@/store/gamificationStore';
import { AppTourProvider } from '@/features/app-tour';
import { AdminWorkspaceLightTheme } from '@/components/theme/AdminWorkspaceLightTheme';
import { prefetchLibraryNav, prefetchWorkspaceNav } from '@/lib/nav/prefetchMainNav';
import { isPlatformAdminRole } from '@/lib/auth/roles';
import { getTrainingDashboard } from '@/features/training/api';
import {
  trainingDashboardQueryKey,
  TRAINING_DASHBOARD_STALE_MS,
} from '@/features/training/dashboardQuery';
import { fetchCommandCenterOverview } from '@/features/platform-ops/api/services';
import {
  commandCenterOverviewQueryKey,
  opsQueryDefaults,
} from '@/features/platform-ops/api/queryDefaults';

const SupportChatWidget = dynamic(
  () =>
    import('@/features/support-agent/SupportChatWidget').then((m) => m.SupportChatWidget),
  { ssr: false },
);

const DNA_PREFETCH_ROLES = ['admin', 'owner'] as const;

export type AppShellProps = {
  children: React.ReactNode;
  /**
   * Dashboard / operator group: main column stays `bg-background` full width (no `sn-v3-canvas` seam).
   * Horizontal rhythm comes from `SnHatchPageCanvas` / page chrome — avoid double inset here.
   */
  enterpriseFrame?: boolean;
};

export function AppShell({ children, enterpriseFrame }: AppShellProps) {
  const rawPathname = usePathname();
  const pathname = rawPathname && legacyPath(rawPathname);
  const { user } = useAuthStore();
  const role = useAuthRole();
  const redirecting = useAdminRedirect(rawPathname ?? '', role === 'admin');
  const immersiveHatchLearn = pathname ? hatchLearnIsImmersivePathname(pathname) : false;
  const immersiveLibraryLesson = Boolean(
    pathname && /^\/library\/courses\/[^/]+\/modules\/[^/]+\/lessons\//.test(pathname),
  );
  const immersiveCoursePlayer = immersiveHatchLearn || immersiveLibraryLesson;
  const isModuleEditor = Boolean(
    pathname && /^\/hatch\/admin\/course\/modules\//.test(pathname),
  );
  /** Owner location setup: full-bleed before the main shell chrome. */
  const hideSidebarForBranchGate = Boolean(
    pathname && pathname.startsWith('/owner/locations/setup'),
  );
  const suppressLearnerChrome = Boolean(pathname?.startsWith('/library'));
  const queryClient = useQueryClient();
  const { initialize, initialized } = useGamificationStore();
  const initRef = useRef(false);
  const navPrefetchRef = useRef(false);
  const prevUserIdRef = useRef<string | undefined>(undefined);

  // Drop cached org/user data when the signed-in account changes (prevents brief
  // cross-account scenario flashes with refetchOnMount: false defaults).
  useEffect(() => {
    const nextId = user?.id;
    const prevId = prevUserIdRef.current;
    if (prevId && prevId !== nextId) {
      queryClient.clear();
      navPrefetchRef.current = false;
      initRef.current = false;
    }
    if (!nextId && prevId) {
      queryClient.clear();
      navPrefetchRef.current = false;
      initRef.current = false;
    }
    prevUserIdRef.current = nextId;
  }, [user?.id, queryClient]);

  useEffect(() => {
    if (!user || initialized || initRef.current) return;
    // Wait for role hydration so we don't kick off XP APIs for platform ops.
    if (role == null) return;
    if (isPlatformAdminRole(role)) return;
    initRef.current = true;
    // Defer XP/achievements so workspace dashboard gets DB connections first.
    const t = window.setTimeout(() => {
      initialize();
    }, 5_000);
    return () => window.clearTimeout(t);
  }, [user, initialized, initialize, role]);

  // Warm nav caches well after first paint so login + home are not competing for bandwidth.
  const isPlatformAdmin = isPlatformAdminRole(role);

  // Prefetch Command Center (not the legacy dashboard overview) once auth is ready.
  useEffect(() => {
    if (!isPlatformAdmin || !user?.id) return;
    void queryClient.prefetchQuery({
      queryKey: commandCenterOverviewQueryKey('30d'),
      queryFn: () => fetchCommandCenterOverview('30d'),
      ...opsQueryDefaults,
    });
  }, [isPlatformAdmin, user?.id, queryClient]);

  // Critical path: warm workspace + library immediately for admins/owners after login.
  useEffect(() => {
    if (!user?.id || role == null || isPlatformAdmin) return;
    if (role !== 'admin' && role !== 'owner') return;
    prefetchWorkspaceNav(queryClient);
    prefetchLibraryNav();
  }, [user?.id, role, isPlatformAdmin, queryClient]);

  useEffect(() => {
    const uid = user?.id;
    if (!uid || navPrefetchRef.current || role == null || isPlatformAdmin) return;
    navPrefetchRef.current = true;

    const run = () => {
      const common = { staleTime: TRAINING_DASHBOARD_STALE_MS } as const;
      void queryClient.prefetchQuery({
        queryKey: trainingDashboardQueryKey(uid),
        queryFn: ({ signal }) => getTrainingDashboard(signal),
        ...common,
      });
      if (role === 'salesrep') {
        void prefetchRepHomeCourseData(queryClient, uid).catch(() => {
          /* home row handles errors */
        });
      }
    };

    // Secondary caches only — after first paint, not competing with dashboard.
    const idleMs = 2_500;
    const schedule =
      typeof window !== 'undefined' && 'requestIdleCallback' in window
        ? (fn: () => void) => {
            const idleId = window.requestIdleCallback(fn, { timeout: idleMs });
            return () => window.cancelIdleCallback(idleId);
          }
        : (fn: () => void) => {
            const t = window.setTimeout(fn, idleMs);
            return () => window.clearTimeout(t);
          };
    return schedule(run);
  }, [user?.id, queryClient, role, isPlatformAdmin]);

  useEffect(() => {
    if (!user?.id || role == null || role === 'salesrep' || isPlatformAdmin) return;
    if (!DNA_PREFETCH_ROLES.includes(role as (typeof DNA_PREFETCH_ROLES)[number])) return;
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
    const t = window.setTimeout(run, 1_500);
    return () => window.clearTimeout(t);
  }, [user?.id, role, queryClient, isPlatformAdmin]);

  const nestedShell = useInsideWorkspaceTopBar();
  // Shown wherever the sidebar is; full-screen lessons and live calls stay chrome-free.
  const adminShell = !nestedShell && (role === 'admin' || (role === 'owner' && isAdminPath(rawPathname ?? '')));
  const adminNav = adminShell ? findNav(rawPathname ?? '') : null;
  const newAdminPage = adminShell && isNewAdminPage(rawPathname ?? '');
  const topBarPage =
    !nestedShell &&
    role &&
    !isPlatformAdmin &&
    !hideSidebarForBranchGate &&
    !immersiveCoursePlayer &&
    !isModuleEditor
      ? (adminNav?.link ? adminNav.module.label : null) ?? workspacePageLabel(pathname ?? '', role)
      : null;

  /** Stable DOM for `children` so route changes do not remount the page tree when `enterpriseFrame` toggles. */
  const mainInner = (
    <div
      className={cn(
        // h-0 + flex-1 creates a reliable scrollport inside the 100dvh shell.
        'flex h-0 min-h-0 w-full min-w-0 flex-1 flex-col',
        enterpriseFrame &&
          (immersiveCoursePlayer
            ? 'overflow-hidden'
            : 'sn-v3-scrollbar overflow-x-hidden overflow-y-auto overscroll-y-contain touch-pan-y'),
      )}
    >
      {newAdminPage || (!redirecting && /^\/app(\/|$)/.test(rawPathname ?? '')) ? <div className="sn-admin-theme flex min-h-full flex-col bg-[color:var(--bg)]">{children}</div> : redirecting ? null : children}
    </div>
  );

  return (
    <WorkspaceTopBarProvider enabled={Boolean(topBarPage)}>
      <div
        className={cn(
          'flex h-[100dvh] max-h-[100dvh] w-full min-h-0 min-w-0 overflow-hidden bg-[var(--bg)]',
          enterpriseFrame && 'sn-app-shell sn-inner-app',
        )}
      >
        <AdminWorkspaceLightTheme />
        {!hideSidebarForBranchGate ? <Sidebar admin={adminShell} /> : null}
        <AdminShell enabled={adminShell && !immersiveCoursePlayer}>
        <AppTourProvider />
        <SettingsModal />
        {!suppressLearnerChrome && !hideSidebarForBranchGate && !isPlatformAdmin ? (
          <StreakAtRiskReminder />
        ) : null}
        {!suppressLearnerChrome && !hideSidebarForBranchGate && !isPlatformAdmin ? (
          <WarmupModal />
        ) : null}
        {user && !hideSidebarForBranchGate && !isPlatformAdmin && !immersiveCoursePlayer ? <SupportChatWidget /> : null}
        <main
          className={cn(
            'relative flex min-h-0 min-w-0 flex-1 flex-col font-sans not-italic',
            enterpriseFrame
              ? 'overflow-hidden bg-[var(--bg)] text-[var(--t1)]'
              : 'sn-v3-scrollbar overflow-y-auto overflow-x-hidden bg-background text-foreground',
            !hideSidebarForBranchGate &&
              !immersiveHatchLearn &&
              !enterpriseFrame &&
              'pt-[calc(52px+env(safe-area-inset-top,0px))] md:pt-0',
            !hideSidebarForBranchGate &&
              !immersiveHatchLearn &&
              enterpriseFrame &&
              'pt-[calc(52px+env(safe-area-inset-top,0px))] md:pt-0',
          )}
        >
          {topBarPage ? <WorkspaceTopBar page={topBarPage} /> : null}
          {!hideSidebarForBranchGate && !isPlatformAdmin ? (
            <Suspense fallback={null}>
              <RepHomeLearningResumeStrip variant="banner" />
            </Suspense>
          ) : null}
          {!hideSidebarForBranchGate && !isPlatformAdmin && !adminShell ? (
            <CompanyDnaResumeStrip variant="banner" />
          ) : null}
          {mainInner}
          {enterpriseFrame && !isModuleEditor && !hideSidebarForBranchGate && !isPlatformAdmin && !immersiveCoursePlayer ? (
            <HatchAdminFooter />
          ) : null}
        </main>
        </AdminShell>
      </div>
    </WorkspaceTopBarProvider>
  );
}