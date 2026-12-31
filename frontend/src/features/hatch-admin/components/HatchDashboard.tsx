'use client';

import { useAuthStore } from '@/store/authStore';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { SalesRepHomeDashboard } from '@/features/home/SalesRepHomeDashboard';
import { greetingFirstNameFromAuth } from '@/lib/utils/display';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { HatchAdminPageSkeleton } from '@/components/hatch/HatchAdminPageSkeleton';
import { AdminTeamOverview } from '@/components/workspace/AdminTeamOverview';
import { HatchManagerCommandCenter } from '@/features/hatch-admin/components/HatchManagerCommandCenter';
import { useHatchCommandCenterData } from '@/features/hatch-admin/hooks/useHatchCommandCenterData';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { DashboardSetupBanner } from '@/components/dashboard/DashboardSetupBanner';
import { Button } from '@/components/ui/button';
import { CommandCenterRouteSkeletonContent } from '@/components/ui/SalesNestSkeletonSections';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';

export type HatchDashboardVariant = 'legacy' | 'enterprise';

function HatchManagerDashboardContent({ variant }: { variant: HatchDashboardVariant }) {
  const { user, profile } = useAuthStore();
  const {
    dashboard,
    enhancedDashboard,
    loading,
    error,
    fetchEnhancedDashboard,
    industryLine,
    dateRange,
    setDateRange,
    rangeDays,
    teamAnalytics,
    teamAnalyticsReady,
    enrolledProgressReps,
  } = useHatchCommandCenterData();

  const nameFromAuth = user ? greetingFirstNameFromAuth(user, profile) : 'there';

  // The overview and its top bar controls load their own data, so they don't wait on this dashboard.
  if (variant === 'enterprise' && !enhancedDashboard && !dashboard) {
    return (
      <HatchLeadLibraryPageChrome className="flex min-h-0 flex-1 flex-col" flat>
        <div className="page-enter flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] antialiased">
          <div className="flex min-h-full min-w-0 flex-1 flex-col gap-[14px] overflow-y-auto px-4 pb-12 pt-0 sm:px-7">
            <AdminTeamOverview displayFirstName={nameFromAuth} />
          </div>
        </div>
      </HatchLeadLibraryPageChrome>
    );
  }

  if (loading && !enhancedDashboard && !dashboard) {
    return (
      <HatchLeadLibraryPageChrome
        className="flex min-h-0 flex-1 flex-col"
        contentClassName={variant === 'enterprise' ? undefined : 'space-y-4 pb-10'}
        flat={variant === 'enterprise'}
      >
        <CommandCenterRouteSkeletonContent />
      </HatchLeadLibraryPageChrome>
    );
  }

  if (error && !enhancedDashboard && !dashboard) {
    return (
      <HatchLeadLibraryPageChrome>
        <div className="flex min-h-[50vh] flex-col items-center justify-center px-6 text-center">
          <p className="text-sn-base font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
            Open the workspace again
          </p>
          <p className="mt-2 max-w-sm text-sn-sm leading-relaxed text-[color:var(--t2)]">
            Try again to load your team, training, and progress.
          </p>
          <Button variant="outline" className="mt-5" onClick={() => void fetchEnhancedDashboard()}>
            Try again
          </Button>
        </div>
      </HatchLeadLibraryPageChrome>
    );
  }

  // Basic dashboard has no team_stats — derive from progress rows so revisit
  // never flashes "No teammates" / zero KPIs while enhanced reloads.
  const effectiveDashboard: EnhancedDashboardData | null = (() => {
    if (enhancedDashboard) return enhancedDashboard;
    if (!dashboard) return null;
    const fromEnhancedShape = dashboard as EnhancedDashboardData;
    if (fromEnhancedShape.team_stats && fromEnhancedShape.course_summary) {
      return fromEnhancedShape;
    }
    const reps = enrolledProgressReps ?? [];
    const graduated = reps.filter(
      (r) => String(r.enrollment_status).toLowerCase() === 'graduated',
    ).length;
    const completed = reps.filter(
      (r) => String(r.enrollment_status).toLowerCase() === 'completed',
    ).length;
    const inProgress = Math.max(0, reps.length - graduated - completed);
    const avg =
      reps.length > 0
        ? Math.round(
            reps.reduce((s, r) => s + (r.progress_percent ?? 0), 0) / reps.length,
          )
        : 0;
    return {
      ...dashboard,
      team_stats: {
        total_enrolled: reps.length,
        in_progress: inProgress,
        completed,
        graduated,
        avg_progress_percent: avg,
      },
      course_summary: fromEnhancedShape.course_summary ?? {
        id: null,
        title: null,
        status: null,
        module_count: 0,
        has_content: false,
      },
    };
  })();

  if (!effectiveDashboard) return null;

  const { checklist, organization_name, setup_completed } = effectiveDashboard;
  const displayFirstName =
    nameFromAuth !== 'there' ? nameFromAuth : organization_name?.trim().split(/\s+/)[0] || 'there';
  const checklistItems = [...checklist.items].sort((a, b) => a.order - b.order);
  const nextStep = checklistItems.find((item) => !item.completed);
  const workspaceKey =
    organization_name?.trim().replace(/\s+/g, '_').replace(/[^\w\-]/g, '').slice(0, 64) || 'default';

  const setupBanner = !setup_completed ? (
    <DashboardSetupBanner
      workspaceKey={workspaceKey}
      completedCount={checklist.completed_count}
      totalCount={checklist.total_count}
      checklistItems={checklistItems}
      nextStep={nextStep}
    />
  ) : null;

  return (
    <HatchLeadLibraryPageChrome
      className="flex min-h-0 flex-1 flex-col"
      contentClassName={variant === 'enterprise' ? undefined : 'space-y-4 pb-10 sm:space-y-5 sm:pb-12 lg:pb-14'}
      flat={variant === 'enterprise'}
    >
      <div className="page-enter flex min-h-0 flex-1 flex-col">
        <HatchManagerCommandCenter
          dashboard={effectiveDashboard}
          displayFirstName={displayFirstName}
          industryLine={industryLine}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          rangeDays={rangeDays}
          teamAnalytics={teamAnalytics}
          teamAnalyticsReady={teamAnalyticsReady}
          enrolledProgressReps={enrolledProgressReps}
          layoutVariant={variant === 'enterprise' ? 'enterprise' : 'legacy'}
          setupBanner={setupBanner}
        />
      </div>
    </HatchLeadLibraryPageChrome>
  );
}

export function HatchDashboardContent({ variant }: { variant: HatchDashboardVariant }) {
  const role = useAuthRole();
  const storeRole = useAuthStore((s) => s.role);
  const profile = useAuthStore((s) => s.profile);
  const hasCachedDashboard = useHatchAdminStore(
    (s) => Boolean(s.enhancedDashboard || s.dashboard),
  );
  // Prefer hydrated role; if parent already gated auth, avoid a skeleton flash on soft nav.
  const effectiveRole = role ?? (profile ? storeRole : null);

  if (effectiveRole == null && !hasCachedDashboard) {
    return <HatchAdminPageSkeleton label="Loading dashboard" />;
  }
  if (effectiveRole === 'salesrep') {
    return (
      <HatchLeadLibraryPageChrome
        className="flex min-h-0 min-w-0 flex-1 flex-col"
        contentClassName="min-h-0"
        flat={variant === 'enterprise'}
      >
        <SalesRepHomeDashboard layout="hatch" />
      </HatchLeadLibraryPageChrome>
    );
  }
  return <HatchManagerDashboardContent variant={variant} />;
}

export default function HatchDashboard() {
  return <HatchDashboardContent variant="legacy" />;
}
