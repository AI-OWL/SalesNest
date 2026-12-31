'use client';

import { TabbedHeader, useTabbedModule } from '@/features/admin-portal/AdminTabs';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Plus } from 'lucide-react';
import { DailyDigestCard } from '@/features/digests/DailyDigestCard';
import { fetchTeam } from '@/features/teams/api';
import type { HatchRepProgressRow } from '@/features/hatch-admin/api';
import type {
  CommandCenterResponse,
  TeamAnalyticsLite,
} from '@/features/hatch-admin/types/commandCenterTypes';
import { CARD_HEAD, CardTitle, EDGE, QUIET_BTN } from '@/components/overview/huddleUi';
import { RepsNeedingAttention } from '@/components/overview/RepsNeedingAttention';
import { DateRangeFilter, FILTER_EDGE, TeamFilter } from '@/components/overview/OverviewFilters';
import {
  presetRange,
  rangeLabel,
  rangePhrase,
  rangeQuery,
  type OverviewRange,
} from '@/components/overview/overviewRange';
import {
  REP_CARD_SURFACE,
} from '@/features/home/RepOverviewCardShell';
import { WorkspaceTopBarActions } from '@/components/layout/WorkspaceTopBar';
import { AdminManageTargetsDrawer } from '@/components/workspace/AdminManageTargetsDrawer';
import { ScrollPop } from '@/components/ui/scroll-pop';
import { AdminOverviewHuddle } from '@/components/workspace/AdminOverviewHuddle';
import {
  AdminOverviewKpis,
  useOverviewKpis,
} from '@/components/workspace/AdminOverviewKpis';
import {
  fetchTeamMonthlyGoals,
  parseTeamMonthlyGoal,
  saveTeamMonthlyTargets,
} from '@/features/home/adminTeamGoalsApi';
import {
  GoalProgressSlider,
  moneySliderStep,
} from '@/features/home/GoalProgressSlider';
import { teamMemberUserIdSet, useAdminTeams, type AdminTeam } from '@/hooks/useAdminTeams';
import { greetingWithName } from '@/lib/timeGreeting';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';

function redistributeTargets(
  rows: { userId: string; target: number }[],
  nextTotal: number,
): { user_id: string; target_amount: number }[] {
  const n = rows.length;
  if (n === 0) return [];
  const current = rows.reduce((s, r) => s + Math.max(0, r.target), 0);
  const targetTotal = Math.max(n, Math.round(nextTotal));
  if (current <= 0) {
    const each = Math.max(1, Math.round(targetTotal / n));
    const out = rows.map((r) => ({ user_id: r.userId, target_amount: each }));
    const sum = out.reduce((s, r) => s + r.target_amount, 0);
    const drift = targetTotal - sum;
    if (out[0]) out[0].target_amount = Math.max(1, out[0].target_amount + drift);
    return out;
  }
  const raw = rows.map((r) => ({
    user_id: r.userId,
    target_amount: Math.max(1, Math.round((Math.max(0, r.target) / current) * targetTotal)),
  }));
  const sum = raw.reduce((s, r) => s + r.target_amount, 0);
  const drift = targetTotal - sum;
  if (raw[0]) raw[0].target_amount = Math.max(1, raw[0].target_amount + drift);
  return raw;
}

const ADMIN_CARD_PAD = 'p-4 sm:p-5';
function money(n: number): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n);
}

function monthShort(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'long' });
}

function latestUpdatedLabel(isos: (string | null | undefined)[]): string {
  const times = isos
    .map((iso) => (iso ? Date.parse(iso) : NaN))
    .filter((n) => Number.isFinite(n)) as number[];
  if (!times.length) return 'No sales updates yet';
  const latest = Math.max(...times);
  const days = Math.floor((Date.now() - latest) / 86_400_000);
  if (days <= 0) return 'Updated today';
  if (days === 1) return 'Updated yesterday';
  return `Updated ${new Date(latest).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

export function AdminTeamOverview({
  displayFirstName = 'there',
  cc: _cc,
  teamAnalytics: _teamAnalytics,
  enrolledProgressReps: _enrolledProgressReps,
  dateRange: _dateRange,
}: {
  displayFirstName?: string;
  cc?: CommandCenterResponse;
  teamAnalytics?: TeamAnalyticsLite;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  dateRange?: AnalyticsDateRange;
}) {
  const userId = useAuthStore((s) => s.user?.id);
  const section = useTabbedModule();
  const queryClient = useQueryClient();
  const now = useMemo(() => new Date(), []);
  const [range, setRange] = useState<OverviewRange>(() => presetRange('month', now));
  const rangeQs = rangeQuery(range);
  const period = rangeLabel(range);
  // Revenue is reported per calendar month, so it follows the month the range ends in.
  const [year, month] = range.end.split('-').map(Number) as [number, number];
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [draftTargetTotal, setDraftTargetTotal] = useState<number | null>(null);
  const [targetSaveError, setTargetSaveError] = useState<string | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<AdminTeam>({
    id: 'all',
    name: 'Everyone',
    color: '#4f8ef7',
    repCount: 0,
  });
  const { teams, orgTeamId } = useAdminTeams();
  const greeting = useMemo(() => greetingWithName(displayFirstName), [displayFirstName]);

  useEffect(() => {
    if (!teams.length) return;
    if (selectedTeam.id === orgTeamId) {
      const org = teams.find((t) => t.id === orgTeamId);
      if (org && selectedTeam.name !== org.name) setSelectedTeam(org);
      return;
    }
    if (!teams.some((t) => t.id === selectedTeam.id)) {
      setSelectedTeam(teams.find((t) => t.id === orgTeamId) ?? teams[0]!);
    }
  }, [teams, selectedTeam.id, selectedTeam.name, orgTeamId]);

  const goalsQuery = useQuery({
    queryKey: ['admin-team-goals', userId, year, month],
    queryFn: async () => {
      const res = await fetchTeamMonthlyGoals(year, month);
      if (res.error || !res.data) throw new Error(res.error || 'Failed to load team goals');
      return parseTeamMonthlyGoal(res.data);
    },
    enabled: Boolean(userId),
    staleTime: 30_000,
  });

  const customTeamMembersQuery = useQuery({
    queryKey: ['overview-team-members', selectedTeam.id],
    queryFn: async () => {
      const res = await fetchTeam(selectedTeam.id);
      if (res.error || !res.data) throw new Error(res.error || 'Failed to load team');
      const members = res.data.members ?? [];
      return { ids: teamMemberUserIdSet(members), members };
    },
    enabled: selectedTeam.id !== orgTeamId,
    staleTime: 30_000,
  });

  const teamMemberIds = useMemo(() => {
    if (selectedTeam.id === orgTeamId) return null as Set<string> | null;
    if (!customTeamMembersQuery.isFetched || customTeamMembersQuery.isError) return null;
    return customTeamMembersQuery.data?.ids ?? new Set<string>();
  }, [
    selectedTeam.id,
    orgTeamId,
    customTeamMembersQuery.data,
    customTeamMembersQuery.isFetched,
    customTeamMembersQuery.isError,
  ]);

  const kpiTeamId = selectedTeam.id === orgTeamId ? null : selectedTeam.id;
  const kpiQuery = useOverviewKpis(kpiTeamId, rangeQs);

  const attentionCount = (kpiQuery.data?.coaching ?? kpiQuery.data?.attention ?? []).length;

  const goals = useMemo(() => {
    const data = goalsQuery.data;
    if (!data) return undefined;
    if (!teamMemberIds) return data;
    const rows = data.rows.filter((r) => teamMemberIds.has(String(r.userId).toLowerCase()));
    const salesTotal = rows.reduce((s, r) => s + r.sales, 0);
    const targetTotal = rows.reduce((s, r) => s + r.target, 0);
    return {
      ...data,
      rows,
      salesTotal,
      targetTotal,
      repsReported: rows.filter((r) => r.exists).length,
      repsTotal: rows.length,
    };
  }, [goalsQuery.data, teamMemberIds]);

  const savedTargetTotal = goals?.targetTotal ?? 0;
  const salesTotal = goals?.salesTotal ?? 0;
  const displayTargetTotal = draftTargetTotal ?? savedTargetTotal;
  const salesPct =
    displayTargetTotal > 0
      ? Math.min(100, Math.round((salesTotal / displayTargetTotal) * 100))
      : 0;
  const remaining = Math.max(0, displayTargetTotal - salesTotal);
  const reportedUpdated = latestUpdatedLabel((goals?.rows ?? []).map((r) => r.updatedAt));
  const targetSliderMin = Math.max(
    moneySliderStep(Math.max(savedTargetTotal, 100_000)),
    Math.ceil(salesTotal) || moneySliderStep(100_000),
  );
  const targetSliderMax = Math.max(
    savedTargetTotal * 2,
    salesTotal * 2,
    200_000,
    targetSliderMin + moneySliderStep(200_000),
  );
  const targetSliderStep = moneySliderStep(targetSliderMax);

  useEffect(() => {
    setDraftTargetTotal(null);
    setTargetSaveError(null);
  }, [year, month, savedTargetTotal, selectedTeam.id]);

  const saveTeamTargetMutation = useMutation({
    mutationFn: async (nextTotal: number) => {
      const rows = goals?.rows ?? [];
      if (!rows.length) throw new Error('No reps to update');
      const targets = redistributeTargets(
        rows.map((r) => ({ userId: r.userId, target: r.target })),
        nextTotal,
      );
      const res = await saveTeamMonthlyTargets(year, month, targets);
      if (res.error || !res.data) throw new Error(res.error || 'Could not save targets');
      return parseTeamMonthlyGoal(res.data);
    },
    onSuccess: (data) => {
      setTargetSaveError(null);
      setDraftTargetTotal(null);
      queryClient.setQueryData(['admin-team-goals', userId, year, month], data);
      void queryClient.invalidateQueries({ queryKey: ['admin-team-goals'] });
      void queryClient.invalidateQueries({ queryKey: ['rep-monthly-goal'] });
    },
    onError: (err: Error) => {
      setTargetSaveError(err.message || 'Could not save targets');
      setDraftTargetTotal(null);
    },
  });

  const focusSubtitle = useMemo(() => {
    if (attentionCount > 0) {
      return attentionCount === 1
        ? '1 rep needs support. Start with them below.'
        : `${attentionCount} reps need support. Start with them below.`;
    }
    return 'Start with coaching signals, then check monthly revenue.';
  }, [attentionCount]);

  const hasAnyTargets = (goals?.targetTotal ?? 0) > 0;
  const hasSalesActivity = (goals?.salesTotal ?? 0) > 0 || (goals?.repsReported ?? 0) > 0;

  return (
    <div className="flex min-w-0 flex-col gap-5 pb-6">
      <WorkspaceTopBarActions>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <TeamFilter
            value={selectedTeam.id}
            onChange={(id) => {
              const next = teams.find((t) => t.id === id);
              if (next) setSelectedTeam(next);
            }}
            label="Filter by team"
            className="sm:min-w-[10.5rem]"
          />
          <Link
            href="/team?tab=teams&create=1"
            aria-label="Create a new team"
            title="Create team"
            className={cn(FILTER_EDGE, 'inline-flex size-9 shrink-0 items-center justify-center rounded-lg border bg-[color:var(--s1)] text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35')}
          >
            <Plus className="size-4" strokeWidth={2.25} aria-hidden />
          </Link>
        </div>

        <DateRangeFilter value={range} onChange={setRange} />

        <Link
          href="/library?tab=courses"
          className="inline-flex h-9 items-center justify-center rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-sm font-medium text-white transition-colors hover:bg-[color:var(--blue-h)]"
        >
          Assign training
        </Link>
      </div>
      </WorkspaceTopBarActions>

      {section ? <TabbedHeader module={section} title={greeting} intro={focusSubtitle} className="pb-0" /> : (
      <header className="min-w-0 pt-6">
        <h1 className="text-sn-2xl font-medium tracking-[-0.02em] text-[color:var(--t1)]">
          {greeting}
        </h1>
        <p className="mt-1.5 max-w-xl text-sn-base leading-normal text-[color:var(--t2)]">
          {focusSubtitle}
        </p>
      </header>
      )}

      <AdminOverviewKpis query={kpiQuery} period={period} phrase={rangePhrase(range)} />

      <DailyDigestCard admin />

      {/* Coaching first — then money. Admins decide who to help before reviewing targets. */}
      <AdminOverviewHuddle teamId={kpiTeamId} range={range} onRangeChange={setRange} />

      <ScrollPop delayMs={80}>
        <RepsNeedingAttention
          query={kpiQuery}
          phrase={rangePhrase(range)}
          sales={goalsQuery.data?.rows}
          salesState={goalsQuery.data ? 'ready' : goalsQuery.isError ? 'error' : 'loading'}
          month={monthShort(year, month)}
        />
      </ScrollPop>

      <ScrollPop delayMs={80}>
        <section
          aria-label="Team revenue"
          className={cn(
            REP_CARD_SURFACE,
            'overflow-hidden',
            hasAnyTargets && !hasSalesActivity &&
              'border-[color:color-mix(in_oklab,var(--a)_28%,var(--line2))]',
          )}
        >
        <div className={cn(CARD_HEAD, 'border-b', EDGE)}>
          <CardTitle
            title={`Team revenue · ${monthShort(year, month)}`}
            info={`${
              range.start.slice(0, 7) === range.end.slice(0, 7)
                ? 'Monthly targets, separate from practice metrics.'
                : `Revenue is tracked by month, so this shows ${monthShort(year, month)}.`
            } The team target is the sum of each rep's target. Figures update when reps report sales.`}
          />
          <button type="button" onClick={() => setTargetsOpen(true)} className={QUIET_BTN}>
            Manage targets
          </button>
        </div>

        {hasAnyTargets && !hasSalesActivity && !goalsQuery.isPending && !goalsQuery.isError ? (
          <div className="flex items-start gap-2.5 border-b border-[color:color-mix(in_oklab,var(--a)_22%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_8%,var(--s1))] px-4 py-2.5 sm:px-5">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[color:var(--a)]" aria-hidden />
            <p className="text-sn-xs leading-snug text-[color:var(--t1)]">
              <span className="font-medium">Targets are set, but no sales are logged yet.</span>{' '}
              <span className="text-[color:var(--t2)]">
                Ask reps to report this month’s revenue so attainment updates.
              </span>
            </p>
          </div>
        ) : null}

        <div
          className={cn(
            'grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(11rem,0.9fr)] lg:items-stretch',
            ADMIN_CARD_PAD,
            'pt-5',
          )}
        >
          <div className="min-w-0">
            {goalsQuery.isPending ? (
              <div className="space-y-3" aria-busy>
                <div className="h-9 w-2/3 sn-sk rounded-md" />
                <div className="h-3 w-40 sn-sk rounded-md" />
              </div>
            ) : goalsQuery.isError ? (
              <p className="text-sn-sm text-[color:var(--t2)]">Could not load team revenue.</p>
            ) : !hasAnyTargets && !hasSalesActivity ? (
              <div className="space-y-2">
                <p className="text-sn-base font-medium text-[color:var(--t1)]">No targets set for this month</p>
                <p className="max-w-md text-sn-sm leading-snug text-[color:var(--t2)]">
                  Use Manage targets to assign monthly goals. Revenue updates appear here as reps report.
                </p>
              </div>
            ) : (
              <>
                <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span
                    className={cn(
                      'text-[32px] font-medium tabular-nums leading-none tracking-[-0.02em]',
                      hasSalesActivity ? 'text-[color:var(--t1)]' : 'text-[color:var(--a)]',
                    )}
                  >
                    {money(salesTotal)}
                  </span>
                  <span className="text-sn-base tabular-nums text-[color:var(--t2)]">
                    of{' '}
                    <span className="font-medium text-[color:var(--t1)]">
                      {money(displayTargetTotal)}
                    </span>{' '}
                    target
                  </span>
                </p>

                <div className="mt-4">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-sn-sm">
                    {hasSalesActivity ? (
                      <>
                        <span className="font-medium tabular-nums text-[color:var(--t1)]">
                          {salesPct}% achieved
                        </span>
                        <span className="text-[color:var(--t2)]">
                          <span className="font-medium tabular-nums text-[color:var(--t1)]">
                            {money(remaining)}
                          </span>{' '}
                          remaining
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-medium text-[color:var(--a)]">0% reported</span>
                        <span className="text-[color:var(--t2)]">
                          {money(displayTargetTotal)} still open
                        </span>
                      </>
                    )}
                  </div>
                  <GoalProgressSlider
                    value={displayTargetTotal}
                    min={targetSliderMin}
                    max={targetSliderMax}
                    step={targetSliderStep}
                    fillRatio={
                      displayTargetTotal > 0 ? Math.min(1, salesTotal / displayTargetTotal) : 0
                    }
                    tone={hasSalesActivity ? 'accent' : 'caution'}
                    disabled={(goals?.rows.length ?? 0) === 0}
                    busy={saveTeamTargetMutation.isPending}
                    ariaLabel="Drag to adjust team target"
                    mapRatioToValue={(ratio) => {
                      if (salesTotal > 0) {
                        const r = Math.max(0.05, Math.min(1, ratio));
                        return Math.round(salesTotal / r);
                      }
                      return Math.round(
                        targetSliderMin + ratio * (targetSliderMax - targetSliderMin),
                      );
                    }}
                    onChange={setDraftTargetTotal}
                    onCommit={(next) => {
                      setDraftTargetTotal(next);
                      if (Math.round(next) === Math.round(savedTargetTotal)) {
                        setDraftTargetTotal(null);
                        return;
                      }
                      saveTeamTargetMutation.mutate(next);
                    }}
                  />
                  <p className="mt-1.5 text-[11px] leading-snug text-[color:var(--t3)]">
                    Drag to adjust team target · saves for each rep when you release
                  </p>
                  {targetSaveError ? (
                    <p className="mt-1 text-sn-xs font-medium text-[color:var(--r)]" role="alert">
                      {targetSaveError}
                    </p>
                  ) : null}
                </div>
              </>
            )}
          </div>

          <div
            className={cn(
              'flex flex-col justify-center gap-1 rounded-[12px] border px-4 py-3.5',
              hasAnyTargets && !hasSalesActivity
                ? 'border-[color:color-mix(in_oklab,var(--a)_24%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_7%,var(--s1))]'
                : 'border-[color:var(--line2)] bg-[color:var(--s2)]/55',
            )}
          >
            <p className="text-[12px] text-[color:var(--t3)]">
              Reps reported
            </p>
            <p
              className={cn(
                'text-[24px] font-medium tabular-nums leading-none tracking-[-0.02em]',
                hasSalesActivity ? 'text-[color:var(--t1)]' : 'text-[color:var(--a)]',
              )}
            >
              {goals?.repsReported ?? 0}
              <span className="text-sn-base font-medium text-[color:var(--t2)]">
                {' '}
                / {goals?.repsTotal ?? 0}
              </span>
            </p>
            <p className="text-sn-xs leading-snug text-[color:var(--t2)]">
              {hasSalesActivity
                ? reportedUpdated
                : (goals?.repsTotal ?? 0) > 0
                  ? 'Waiting on first update'
                  : 'No reps to report'}
            </p>
          </div>
        </div>
        </section>
      </ScrollPop>

      <AdminManageTargetsDrawer
        open={targetsOpen}
        onOpenChange={setTargetsOpen}
        year={year}
        month={month}
      />
    </div>
  );
}
