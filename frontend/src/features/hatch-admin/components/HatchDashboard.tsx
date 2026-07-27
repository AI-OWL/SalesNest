'use client';

import { useAuthStore } from '@/store/authStore';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { SalesRepHomeDashboard } from '@/features/home/SalesRepHomeDashboard';
import { greetingFirstNameFromAuth } from '@/lib/utils/display';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { HatchAdminPageSkeleton } from '@/components/hatch/HatchAdminPageSkeleton';
import { HatchManagerCommandCenter } from '@/features/hatch-admin/components/HatchManagerCommandCenter';
import { useHatchCommandCenterData } from '@/features/hatch-admin/hooks/useHatchCommandCenterData';
import { DashboardSetupBanner } from '@/components/dashboard/DashboardSetupBanner';
import { Button } from '@/components/ui/button';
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

  // Paint greeting immediately — never hold the whole workspace on a blank morph spinner.
  if (loading && !enhancedDashboard && !dashboard) {
    const hour = new Date().getHours();
    const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    return (
      <HatchLeadLibraryPageChrome
        className="flex min-h-0 flex-1 flex-col"
        contentClassName={variant === 'enterprise' ? undefined : 'space-y-4 pb-10'}
        flat={variant === 'enterprise'}
      >
        <div className="space-y-6 px-1 pt-2" aria-busy aria-label="Loading dashboard">
          <div>
            <p className="text-[13px] text-[color:var(--t3)]">{hello}</p>
            <h1 className="mt-1 text-[28px] font-semibold tracking-tight text-[color:var(--t1)]">
              {nameFromAuth !== 'there' ? nameFromAuth : 'there'}
            </h1>
            <p className="mt-1 text-[13px] text-[color:var(--t3)]">Loading your workspace…</p>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-[88px] rounded-xl sn-skeleton" />
            ))}
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="h-[220px] rounded-xl sn-skeleton" />
            <div className="h-[220px] rounded-xl sn-skeleton" />
          </div>
        </div>
      </HatchLeadLibraryPageChrome>
    );
  }

  if (error && !enhancedDashboard && !dashboard) {
    return (
      <HatchLeadLibraryPageChrome>
        <div className="py-20 text-center">
          <p className="text-amber-600 dark:text-amber-400">{error}</p>
          <p className="mt-2 text-sm text-[color:var(--t2)]">
            We&apos;re still waking up your workspace — try again in a moment.
          </p>
          <Button variant="outline" className="mt-4 rounded-xl" onClick={() => void fetchEnhancedDashboard()}>
            Retry
          </Button>
        </div>
      </HatchLeadLibraryPageChrome>
    );
  }

  const effectiveDashboard: EnhancedDashboardData | null = enhancedDashboard
    ? enhancedDashboard
    : dashboard
      ? {
          ...dashboard,
          team_stats: {
            total_enrolled: 0,
            in_progress: 0,
            completed: 0,
            graduated: 0,
            avg_progress_percent: 0,
          },
          course_summary: {
            id: null,
            title: null,
            status: null,
            module_count: 0,
            has_content: false,
          },
        }
      : null;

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
    </HatchLeadLibraryPageChrome>
  );
}

export function HatchDashboardContent({ variant }: { variant: HatchDashboardVariant }) {
  const role = useAuthRole();
  if (role == null) {
    return <HatchAdminPageSkeleton label="Loading dashboard" />;
  }
  if (role === 'salesrep') {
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
