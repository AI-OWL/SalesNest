'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, GraduationCap, Layers3, UserSearch, Users } from 'lucide-react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { utils, writeFileXLSX } from 'xlsx';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome';
import { A_EASE, A_FOCUS, A_ITEM } from '@/components/analytics/analyticsUi';
import { AnalyticsDashboardSkeleton } from '@/components/analytics/AnalyticsDashboardSkeleton';
import { MemberSearchPicker, type MemberOption } from '@/components/analytics/MemberSearchPicker';
import type { HatchRepProgressRow } from '@/features/hatch-admin/api';
import { AnalyticsDateRangeControl } from '@/components/analytics/AnalyticsDateRangeControl';
import { ManagerIndividualPanel } from '@/components/analytics/manager/ManagerIndividualPanel';
import { ManagerPerformanceView } from '@/components/analytics/manager/ManagerPerformanceView';
import { ManagerStandupView } from '@/components/analytics/manager/ManagerStandupView';
import {
  analyticsOverviewQueryKey,
  analyticsMemberQueryKey,
  analyticsSearchableMembersQueryKey,
  ANALYTICS_MEMBER_STALE_MS,
  ANALYTICS_MEMBERS_STALE_MS,
  ANALYTICS_OVERVIEW_STALE_MS,
  loadAnalyticsOverview,
  loadAnalyticsSearchableMembers,
  loadMemberAnalyticsSlice,
  prefetchMemberAnalyticsSlice,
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
import { cn } from '@/lib/utils';

type AnalyticsTab = 'standup' | 'performance' | 'individual';

const TABS = [
  ['standup', 'Standup'],
  ['performance', 'Team performance'],
  ['individual', 'Individual'],
] as const satisfies readonly (readonly [AnalyticsTab, string])[];

function repLabel(rep: HatchRepProgressRow): string {
  return rep.full_name?.trim() || rep.email?.split('@')[0]?.trim() || 'Member';
}

function teamLabel(rep: HatchRepProgressRow): string {
  const r = rep as HatchRepProgressRow & { team_name?: string | null; team?: string | null };
  return r.team_name || r.team || '';
}

export default function LearningAnalyticsClient() {
  const queryClient = useQueryClient();
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(DEFAULT_ANALYTICS_DATE_RANGE);
  const rangeDays = effectiveRangeDays(dateRange);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [tab, setTab] = useState<AnalyticsTab>('standup');
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const openRep = (userId: string) => {
    setSelectedMemberId(userId);
    setTab('individual');
  };

  const membersQuery = useQuery({
    queryKey: analyticsSearchableMembersQueryKey(),
    queryFn: loadAnalyticsSearchableMembers,
    staleTime: ANALYTICS_MEMBERS_STALE_MS,
  });

  const overviewQuery = useQuery({
    queryKey: analyticsOverviewQueryKey(dateRange),
    queryFn: () => loadAnalyticsOverview(dateRange),
    staleTime: ANALYTICS_OVERVIEW_STALE_MS,
    placeholderData: keepPreviousData,
  });

  const memberQuery = useQuery({
    queryKey: analyticsMemberQueryKey(selectedMemberId ?? '', dateRange),
    queryFn: () => loadMemberAnalyticsSlice(selectedMemberId!, dateRange),
    enabled: Boolean(selectedMemberId),
    staleTime: ANALYTICS_MEMBER_STALE_MS,
    placeholderData: keepPreviousData,
  });

  const overview = overviewQuery.data;
  const reps = useMemo(() => overview?.reps ?? [], [overview?.reps]);
  const heatmap = overview?.heatmap ?? [];
  const completion = overview?.completion_over_time ?? [];
  const workspaceKpis = overview?.workspace_kpis ?? null;
  const headlineEnrolled = workspaceKpis?.enrolled ?? overview?.total_enrolled ?? reps.length;

  const progressByUserId = useMemo(
    () => new Map(reps.map((r) => [r.user_id, r])),
    [reps],
  );

  const memberOptions = useMemo<MemberOption[]>(
    () =>
      (membersQuery.data ?? [])
        .map((m) => {
          const progress = progressByUserId.get(m.user_id);
          return {
            userId: m.user_id,
            name:
              m.full_name?.trim() ||
              progress?.full_name?.trim() ||
              m.email?.split('@')[0]?.trim() ||
              'Member',
            teamLabel: progress ? teamLabel(progress) || undefined : undefined,
            progressPercent: Math.round(
              progress?.progress_percent ?? m.progress_percent ?? 0,
            ),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [membersQuery.data, progressByUserId],
  );

  const selectedRep = useMemo(
    () =>
      (selectedMemberId ? progressByUserId.get(selectedMemberId) : null) ??
      reps.find((r) => r.user_id === selectedMemberId) ??
      null,
    [reps, selectedMemberId, progressByUserId],
  );

  const selectedDisplayName = useMemo(() => {
    if (!selectedMemberId) return null;
    const opt = memberOptions.find((m) => m.userId === selectedMemberId);
    if (opt) return opt.name;
    if (selectedRep) return repLabel(selectedRep);
    return 'Member';
  }, [selectedMemberId, memberOptions, selectedRep]);

  const overviewPending = overviewQuery.isPending && !overview;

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
      const scope = selectedRep ? repLabel(selectedRep) : 'Team';
      utils.book_append_sheet(
        wb,
        utils.json_to_sheet([
          {
            scope,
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
      const memberModules = memberQuery.data?.detail?.modules;
      if (memberModules?.length) {
        utils.book_append_sheet(
          wb,
          utils.json_to_sheet(
            memberModules.map((m) => ({
              module: m.module_title,
              status: m.status,
              blocks_completed: m.blocks_completed,
              blocks_total: m.blocks_total,
              time_spent_seconds: m.time_spent_seconds,
            })),
          ),
          'member_modules',
        );
      }
      writeFileXLSX(
        wb,
        `analytics-${scope.toLowerCase().replace(/\s+/g, '-')}-${analyticsRangeQueryKey(dateRange)}.xlsx`,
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
  const memberDetailLoading = Boolean(selectedMemberId) && memberQuery.isFetching && !memberQuery.data?.detail;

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
  const showTabs = !showEmptySetup && !overviewPending && !overviewQuery.isError;

  return (
    <div className={cn('w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
        <motion.header
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: A_EASE }}
          className="flex flex-col gap-4"
        >
          {/*
            Row 1: identity + the one-off actions (jump to a member,
            export). Row 2 (below): tabs and the date range control share
            one bottom-bordered strip, since the date range is a filter
            on whichever tab is showing — tying them together reads as
            one connected control bar instead of the tab pill floating
            disconnected below a wide empty gap, which is what made the
            old header feel like three unrelated toolbars stacked up.
          */}
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                Analytics
              </p>
              <h1 className="mt-1.5 text-[clamp(1.45rem,2.4vw,1.7rem)] font-semibold leading-[1.2] tracking-[-0.035em] text-[color:var(--t1)]">
                {tab === 'individual' && selectedDisplayName
                  ? selectedDisplayName
                  : tab === 'performance'
                    ? 'Team performance'
                    : 'Manager standup'}
              </h1>
              <p className="mt-2 max-w-[58ch] text-[13px] leading-[1.55] text-[color:var(--t2)]">
                {showEmptySetup
                  ? 'Track readiness and risk once your team starts training.'
                  : tab === 'standup'
                    ? 'Who to talk to, who can go live, and what to do next.'
                    : tab === 'performance'
                      ? 'Team trends and the people behind the numbers.'
                      : 'Readiness, scores, scenarios, and courses still open.'}
              </p>
            </div>

            {!showEmptySetup ? (
              <div className="flex w-full shrink-0 flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center sm:gap-2.5">
                <AnalyticsDateRangeControl
                  value={dateRange}
                  onChange={setDateRange}
                  ariaLabel="Analytics time range"
                />
                <button
                  type="button"
                  onClick={exportWorkbook}
                  disabled={!canExport}
                  title="Download this view as a spreadsheet"
                  className={cn(
                    'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-2',
                    'text-[13px] font-semibold leading-none tracking-[-0.02em] text-[color:var(--t1)] transition-colors',
                    'hover:bg-[color:var(--s2)] disabled:cursor-not-allowed disabled:opacity-50',
                    A_FOCUS,
                  )}
                >
                  <Download className="size-4 text-[color:var(--t2)]" aria-hidden />
                  Export
                </button>
              </div>
            ) : null}
          </div>

          {exportMessage ? (
            <p className="text-[11px] text-[color:var(--t3)] lg:text-right" role="status">
              {exportMessage}
            </p>
          ) : null}

          {showTabs ? (
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-[color:var(--line2)]">
              <div role="tablist" aria-label="Analytics views" className="flex items-center gap-6">
                {TABS.map(([id, label]) => {
                  const selected = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setTab(id)}
                      className={cn(
                        'relative whitespace-nowrap pb-3 text-[13px] font-semibold transition-colors',
                        A_FOCUS,
                        selected ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                      )}
                    >
                      {label}
                      {selected ? (
                        <motion.span
                          layoutId="analytics-admin-tab"
                          className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-[color:var(--blue)]"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <div className="pb-2.5">
                <MemberSearchPicker
                  members={memberOptions}
                  selectedId={selectedMemberId}
                  onSelect={(id) => {
                    setSelectedMemberId(id);
                    if (id) setTab('individual');
                  }}
                  loading={membersQuery.isPending && !membersQuery.data}
                  loadError={
                    membersQuery.isError
                      ? (membersQuery.error as Error)?.message ?? 'Could not load members'
                      : null
                  }
                  onboardingPhase={onboardingReady ? onboardingPhase ?? undefined : undefined}
                  onboardingReady={onboardingReady}
                  onboardingVariant="repProgress"
                  onMemberPrefetch={(userId) => {
                    void prefetchMemberAnalyticsSlice(queryClient, userId, dateRange);
                  }}
                  className="w-full sm:w-[240px]"
                />
              </div>
            </div>
          ) : null}
        </motion.header>

        {overviewQuery.isError ? (
          <section className={cn(ENTERPRISE_SURFACE_PANEL, 'p-10 text-center')}>
            <p className="text-[15px] font-semibold tracking-[-0.015em] text-[color:var(--t1)]">
              Could not load analytics
            </p>
            <p className="mx-auto mt-1.5 max-w-[46ch] text-[13px] leading-[1.55] text-[color:var(--t2)]">
              {(overviewQuery.error as Error)?.message ?? 'Please try again.'}
            </p>
            <button
              type="button"
              onClick={() => void overviewQuery.refetch()}
              className={cn(
                'mt-5 inline-flex h-10 items-center rounded-[10px] bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white',
                'transition-opacity hover:opacity-90',
                A_FOCUS,
              )}
            >
              Retry
            </button>
          </section>
        ) : overviewPending ? (
          <AnalyticsDashboardSkeleton />
        ) : noData ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: A_EASE }}
          >
            <AnalyticsEmptyState
              phase={onboardingPhase}
              onboardingReady={onboardingReady}
              hasTeam={hasTeam}
              moduleCount={overview?.modules_published ?? 0}
              totalEnrolled={headlineEnrolled}
            />
          </motion.div>
        ) : (
          <div
            className={cn(
              'transition-opacity duration-200',
              overviewQuery.isFetching && !overviewPending ? 'opacity-60' : 'opacity-100',
            )}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={tab === 'individual' ? `individual-${selectedMemberId ?? 'none'}` : tab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.28, ease: A_EASE }}
              >
                {tab === 'standup' ? (
                  <ManagerStandupView
                    reps={reps}
                    heatmap={heatmap}
                    onOpenRep={openRep}
                    onAssignWeakSkill={() => {
                      window.location.assign('/analytics/skills');
                    }}
                  />
                ) : null}

                {tab === 'performance' ? (
                  <ManagerPerformanceView
                    reps={reps}
                    heatmap={heatmap}
                    completion={completion}
                    onOpenRep={openRep}
                  />
                ) : null}

                {tab === 'individual' ? (
                  selectedRep ? (
                    <ManagerIndividualPanel
                      rep={selectedRep}
                      detail={memberQuery.data?.detail ?? null}
                      sessions={memberQuery.data?.sessions ?? []}
                      voiceSessions={memberQuery.data?.voice_sessions ?? []}
                      heatmap={heatmap}
                      loading={memberDetailLoading}
                    />
                  ) : (
                    <motion.section
                      variants={A_ITEM}
                      initial="hidden"
                      animate="show"
                      className={cn(ENTERPRISE_SURFACE_PANEL, 'p-12 text-center')}
                    >
                      <span
                        className="mx-auto mb-4 flex size-11 items-center justify-center rounded-full bg-[color:var(--s2)]"
                        aria-hidden
                      >
                        <UserSearch className="size-5 text-[color:var(--t2)]" />
                      </span>
                      <p className="text-[15px] font-semibold tracking-[-0.015em] text-[color:var(--t1)]">
                        Search a rep above to see readiness end to end
                      </p>
                      <p className="mx-auto mt-1.5 max-w-[48ch] text-[13px] leading-[1.55] text-[color:var(--t2)]">
                        Course time, quizzes, voice drills, and every scenario report card.
                      </p>
                    </motion.section>
                  )
                ) : null}
              </motion.div>
            </AnimatePresence>
          </div>
        )}

        {!noData && !overviewPending ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.25, duration: 0.35 }}
            className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-[color:var(--line2)] px-1 pt-5"
          >
            <span className="text-[12px] text-[color:var(--t3)]">
              {selectedDisplayName
                ? `Viewing ${selectedDisplayName} · ${analyticsRangeLabel(dateRange)}`
                : `Team overview · ${analyticsRangeLabel(dateRange)}`}
            </span>
            <div className="inline-flex items-center gap-1">
              {(
                [
                  ['/team', Users, 'Team'],
                  ['/analytics/skills', GraduationCap, 'Skills'],
                  ['/library', Layers3, 'Library'],
                ] as const
              ).map(([href, Icon, label]) => (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[12px] font-semibold text-[color:var(--t2)]',
                    'transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
                    A_FOCUS,
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                  {label}
                </Link>
              ))}
            </div>
          </motion.div>
        ) : null}
      </div>
    </div>
  );
}