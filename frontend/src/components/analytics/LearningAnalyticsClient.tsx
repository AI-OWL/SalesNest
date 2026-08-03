'use client';

import { Suspense, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { Download, Layers3, Users } from 'lucide-react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { utils, writeFileXLSX } from 'xlsx';
import {
  ANALYTICS_MAIN_SCROLL_CLASS,
  ANALYTICS_PAGE_TYPOGRAPHY,
  ANALYTICS_SUBTITLE_CLASS,
  ANALYTICS_SURFACE_PANEL,
  ANALYTICS_TITLE_CLASS,
  ANALYTICS_TOOLBAR_BTN_CLASS,
} from '@/components/analytics/analyticsChrome';
import { MemberAnalyticsDashboard } from '@/components/analytics/MemberAnalyticsDashboard';
import type { HatchRepProgressRow } from '@/features/hatch-admin/api';
import { AnalyticsDateRangeControl } from '@/components/analytics/AnalyticsDateRangeControl';
import {
  AnalyticsPageTabBar,
  useAnalyticsOverviewTab,
  type AnalyticsPageTabId,
} from '@/components/analytics/AnalyticsPageTabBar';
import { KpiMetricsStrip, kpiFromWorkspaceSnapshot } from '@/components/workspace/KPICards';
import {
  analyticsOverviewQueryKey,
  ANALYTICS_OVERVIEW_STALE_MS,
  loadAnalyticsOverview,
} from '@/lib/analytics/analyticsQuery';
import {
  analyticsRangeLabel,
  analyticsRangeQueryKey,
  DEFAULT_ANALYTICS_DATE_RANGE,
  effectiveRangeDays,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { AnalyticsEmptyState } from '@/components/analytics/AnalyticsEmptyState';
import { useWorkspaceOnboardingPhase } from '@/hooks/useWorkspaceOnboardingPhase';
import { isAnalyticsOverviewEmpty } from '@/lib/analytics/isAnalyticsOverviewEmpty';
import { useAppTopLoader } from '@/hooks/useAppTopLoader';
import { InAppRouteLoading } from '@/components/layout/InAppRouteLoading';
import { cn } from '@/lib/utils';
import { humanizeDisplayText } from '@/lib/copy/humanize';

const TeamSkillsAnalyticsView = dynamic(
  () => import('@/app/(shell)/(workspace)/analytics/skills/TeamSkillsAnalyticsView'),
  { ssr: false },
);

function repLabel(rep: HatchRepProgressRow): string {
  return rep.full_name?.trim() || rep.email?.split('@')[0]?.trim() || 'Member';
}

function teamLabel(rep: HatchRepProgressRow): string {
  const r = rep as HatchRepProgressRow & { team_name?: string | null; team?: string | null };
  return r.team_name || r.team || '';
}

function chartSectionForTab(tab: AnalyticsPageTabId): 'overview' | 'modules' | 'trends' {
  if (tab === 'modules' || tab === 'trends') return tab;
  return 'overview';
}

function LearningAnalyticsClientInner() {
  const { activeTab, setActiveTab } = useAnalyticsOverviewTab();
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(DEFAULT_ANALYTICS_DATE_RANGE);
  const rangeDays = effectiveRangeDays(dateRange);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const overviewQuery = useQuery({
    queryKey: analyticsOverviewQueryKey(dateRange),
    queryFn: () => loadAnalyticsOverview(dateRange),
    staleTime: ANALYTICS_OVERVIEW_STALE_MS,
    placeholderData: keepPreviousData,
  });

  const overview = overviewQuery.data;
  const reps = useMemo(() => overview?.reps ?? [], [overview?.reps]);
  const heatmap = overview?.heatmap ?? [];
  const completion = overview?.completion_over_time ?? [];
  const workspaceKpis = overview?.workspace_kpis ?? null;
  const headlineEnrolled = workspaceKpis?.enrolled ?? overview?.total_enrolled ?? reps.length;

  const overviewKpi = useMemo(
    () => (workspaceKpis ? kpiFromWorkspaceSnapshot(workspaceKpis) : null),
    [workspaceKpis],
  );

  const overviewPending = overviewQuery.isPending && !overview;

  // Keep the top blue bar through data fetch , no intermediate skeleton flash.
  useAppTopLoader(overviewPending);

  const canExport =
    !overviewPending &&
    Boolean(
      reps.length ||
        heatmap.length ||
        completion.length ||
        workspaceKpis ||
        overview?.total_enrolled,
    );

  const exportWorkbook = () => {
    if (!canExport) return;
    setExportMessage(null);
    try {
      const wb = utils.book_new();
      utils.book_append_sheet(
        wb,
        utils.json_to_sheet([
          {
            scope: 'Team',
            range_key: analyticsRangeQueryKey(dateRange),
            range_days: rangeDays,
            enrolled: headlineEnrolled,
            sessions: workspaceKpis?.sessions ?? '',
            exported_at: new Date().toISOString(),
          },
        ]),
        'summary',
      );
      if (reps.length) {
        utils.book_append_sheet(
          wb,
          utils.json_to_sheet(
            reps.map((r) => ({
              name: repLabel(r),
              team: teamLabel(r),
              progress_percent: r.progress_percent,
              avg_score: r.avg_score ?? '',
              last_active_at: r.last_active_at ?? '',
            })),
          ),
          'members',
        );
      }
      if (completion.length) {
        utils.book_append_sheet(
          wb,
          utils.json_to_sheet(
            completion.map((row) => ({
              date: row.date,
              completion_pct: row.completion_pct,
            })),
          ),
          'completion_trend',
        );
      }
      if (heatmap.length) {
        utils.book_append_sheet(
          wb,
          utils.json_to_sheet(
            heatmap.map((cell) => ({
              rep_name: cell.rep_name,
              module_title: cell.module_title,
              status: cell.status,
              score: cell.score ?? '',
            })),
          ),
          'module_heatmap',
        );
      }
      writeFileXLSX(
        wb,
        `analytics-team-${analyticsRangeQueryKey(dateRange)}.xlsx`,
      );
      setExportMessage('Download started.');
    } catch (err) {
      setExportMessage(
        err instanceof Error ? err.message : 'Export failed. Please try again.',
      );
    }
  };

  const noData =
    !overviewPending && !overviewQuery.isError && isAnalyticsOverviewEmpty(overview);

  const hasMeasurableAnalytics =
    !noData &&
    (reps.some(
      (r) =>
        (r.progress_percent ?? 0) > 0 ||
        (r.completed_modules ?? 0) > 0 ||
        Boolean(r.last_active_at),
    ) ||
      heatmap.some((h) => {
        const s = String(h.status ?? '').toLowerCase();
        return s === 'passed' || s === 'failed' || s === 'in_progress';
      }));

  const { phase: onboardingPhase, onboardingReady, hasTeam } = useWorkspaceOnboardingPhase({
    totalEnrolled: headlineEnrolled,
    moduleCount: overview?.modules_published,
    hasRepAnalyticsData: hasMeasurableAnalytics,
  });

  const showEmptySetup =
    !overviewPending && !overviewQuery.isError && noData;

  const showSkills = activeTab === 'skills';
  const showCharts = !showEmptySetup && !overviewPending && !overviewQuery.isError && !noData;

  if (overviewPending) {
    return (
      <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ANALYTICS_PAGE_TYPOGRAPHY)}>
        <span className="sr-only">Loading team analytics</span>
      </div>
    );
  }

  return (
    <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ANALYTICS_PAGE_TYPOGRAPHY)}>
      <div className={ANALYTICS_MAIN_SCROLL_CLASS}>
        <header className="flex flex-col gap-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
            <div className="min-w-0 flex-1">
              <h1 className={ANALYTICS_TITLE_CLASS}>Team analytics</h1>
              <p className={ANALYTICS_SUBTITLE_CLASS}>
                {showEmptySetup
                  ? 'Track completion, engagement, and bottlenecks once your team starts training.'
                  : 'Progress, engagement, bottlenecks, and skill profiles in one view.'}
              </p>
            </div>

            <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
              {!showEmptySetup ? (
                <>
                  <button
                    type="button"
                    onClick={exportWorkbook}
                    disabled={!canExport}
                    className={ANALYTICS_TOOLBAR_BTN_CLASS}
                  >
                    <Download className="size-3.5" /> Export
                  </button>
                  {exportMessage ? (
                    <p className="w-full text-right text-[11px] text-[color:var(--t3)] sm:w-auto" role="status">
                      {humanizeDisplayText(exportMessage)}
                    </p>
                  ) : null}
                  <AnalyticsDateRangeControl
                    value={dateRange}
                    onChange={setDateRange}
                    ariaLabel="Analytics time range"
                  />
                </>
              ) : null}
            </div>
          </div>

          {!showEmptySetup && !overviewPending && !overviewQuery.isError && overviewKpi ? (
            <KpiMetricsStrip
              dateRange={dateRange}
              kpi={overviewKpi}
              rangeScoped
              variant="flat"
            />
          ) : null}

          {!showEmptySetup && !overviewPending && !overviewQuery.isError ? (
            <AnalyticsPageTabBar active={activeTab} onChange={setActiveTab} />
          ) : null}
        </header>

        {overviewQuery.isError ? (
          <section className={cn(ANALYTICS_SURFACE_PANEL, 'mt-6 p-8 text-center')}>
            <p className="text-[14px] font-medium text-[color:var(--t1)]">Could not load analytics</p>
            <p className="mt-1 text-[13px] text-[color:var(--t3)]">
              {(overviewQuery.error as Error)?.message ?? 'Please try again.'}
            </p>
            <button
              type="button"
              onClick={() => void overviewQuery.refetch()}
              className="mt-4 rounded-md bg-[color:var(--blue)] px-4 py-2 text-[12px] font-semibold text-white"
            >
              Retry
            </button>
          </section>
        ) : noData ? (
          <AnalyticsEmptyState
            phase={onboardingPhase}
            onboardingReady={onboardingReady}
            hasTeam={hasTeam}
            moduleCount={overview?.modules_published ?? 0}
            totalEnrolled={headlineEnrolled}
          />
        ) : (
          <div
            className={cn(
              'mt-5 transition-opacity duration-200',
              overviewQuery.isFetching && !overviewPending ? 'opacity-90' : 'opacity-100',
            )}
          >
            {/* Keep skills mounted so tab switches do not remount / reload */}
            <div className={cn(!showSkills && 'hidden')}>
              <TeamSkillsAnalyticsView embedded dateRange={dateRange} />
            </div>
            {!showSkills ? (
              <MemberAnalyticsDashboard
                reps={reps}
                totalEnrolled={headlineEnrolled}
                heatmap={heatmap}
                completion={completion}
                studyTimeByDay={overview?.study_time_by_day}
                loginActivity={overview?.login_activity}
                progressStatusOverTime={overview?.progress_status_over_time}
                rangeDays={rangeDays}
                section={chartSectionForTab(activeTab)}
              />
            ) : null}
          </div>
        )}

        {showCharts ? (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line2)] pt-4 text-[12px] text-[color:var(--t3)]">
            <span>{`Team overview · ${analyticsRangeLabel(dateRange)}`}</span>
            <div className="inline-flex items-center gap-3">
              <Link
                href="/team"
                className="inline-flex items-center gap-1 font-medium text-[color:var(--blue)] hover:opacity-80"
              >
                <Users className="size-3.5" />
                Team
              </Link>
              <Link
                href="/library"
                className="inline-flex items-center gap-1 font-medium text-[color:var(--t2)] hover:text-[color:var(--blue)]"
              >
                <Layers3 className="size-3.5" />
                Library
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function LearningAnalyticsClient() {
  return (
    <Suspense fallback={<InAppRouteLoading label="Loading team analytics" embedded />}>
      <LearningAnalyticsClientInner />
    </Suspense>
  );
}
