'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, DollarSign, Info, PiggyBank, Target, TrendingUp } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { analyticsRangeBounds, type AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import {
  fetchTeamMonthlyGoals,
  parseTeamMonthlyGoal,
} from '@/features/home/adminTeamGoalsApi';
import { AdminManageTargetsDrawer } from '@/components/workspace/AdminManageTargetsDrawer';
import { useAuthStore } from '@/store/authStore';
import { ADMIN_EMPTY } from '@/components/analytics/adminPage/adminAnalyticsShared';

const TABLE_PREVIEW = 4;

function money(n: number): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n);
}

function moneyShort(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}k`;
  return money(n);
}

function monthFromRangeEnd(range: AnalyticsDateRange): { year: number; month: number } {
  const { endMs } = analyticsRangeBounds(range);
  const d = new Date(endMs);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function shiftMonth(year: number, month: number, delta: number) {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function monthLabel(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
  });
}

function monthLong(year: number, month: number): string {
  return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

type ParsedGoals = ReturnType<typeof parseTeamMonthlyGoal>;

function filterGoals(data: ParsedGoals, repIds: Set<string> | null): ParsedGoals {
  if (!repIds) return data;
  const rows = data.rows.filter((r) => repIds.has(r.userId));
  let salesTotal = 0;
  let targetTotal = 0;
  let repsReported = 0;
  for (const r of rows) {
    targetTotal += r.target;
    if (r.exists) {
      salesTotal += r.sales;
      repsReported += 1;
    }
  }
  return {
    ...data,
    rows,
    salesTotal,
    targetTotal,
    repsReported,
    repsTotal: rows.length,
  };
}

function achievedPct(sales: number, target: number): number | null {
  if (target <= 0) return null;
  return Math.round((sales / target) * 100);
}

function AchievedPill({ pct, reported }: { pct: number | null; reported: boolean }) {
  if (!reported) {
    return (
      <span className="inline-flex rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-semibold tabular-nums text-[color:var(--t3)]">
        {ADMIN_EMPTY}
      </span>
    );
  }
  if (pct == null) {
    return (
      <span className="inline-flex rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-semibold text-[color:var(--t3)]">
        {ADMIN_EMPTY}
      </span>
    );
  }
  const tone =
    pct >= 100
      ? 'bg-[color:var(--gt)] text-[color:var(--g)] ring-[color:var(--gb)]'
      : pct >= 85
        ? 'bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s1))] text-[color:var(--g)] ring-[color:color-mix(in_oklab,var(--g)_25%,transparent)]'
        : 'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s1))] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_25%,transparent)]';
  return (
    <span className={cn('inline-flex rounded-md px-2 py-0.5 text-sn-xs font-semibold tabular-nums ring-1 ring-inset', tone)}>
      {pct}%
    </span>
  );
}

export type AdminTeamSalesTabProps = {
  dateRange: AnalyticsDateRange;
  repIds: Set<string> | null;
};

export function AdminTeamSalesTab({ dateRange, repIds }: AdminTeamSalesTabProps) {
  const userId = useAuthStore((s) => s.user?.id);
  const queryClient = useQueryClient();
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [showAllReps, setShowAllReps] = useState(false);

  const focus = useMemo(() => monthFromRangeEnd(dateRange), [dateRange]);
  const compare = useMemo(() => shiftMonth(focus.year, focus.month, -1), [focus]);
  const trendMonths = useMemo(
    () => [
      shiftMonth(focus.year, focus.month, -2),
      shiftMonth(focus.year, focus.month, -1),
      focus,
    ],
    [focus],
  );

  const monthQueries = useQueries({
    queries: trendMonths.map(({ year, month }) => ({
      queryKey: ['admin-team-sales-goals', userId, year, month, repIds ? [...repIds].sort().join(',') : 'all'],
      queryFn: async () => {
        const res = await fetchTeamMonthlyGoals(year, month);
        if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load revenue');
        return filterGoals(parseTeamMonthlyGoal(res.data), repIds);
      },
      enabled: Boolean(userId),
      staleTime: 30_000,
    })),
  });

  const loading = monthQueries.some((q) => q.isPending && !q.data);
  const current = monthQueries[2]?.data;
  const salesPct = useMemo(() => {
    if (!current || current.targetTotal <= 0) return 0;
    return Math.min(100, Math.round((current.salesTotal / current.targetTotal) * 100));
  }, [current]);

  const remaining = current ? Math.max(0, current.targetTotal - current.salesTotal) : 0;
  const missingReps = current ? current.repsTotal - current.repsReported : 0;
  const priorMonth = monthQueries[1]?.data;

  const kpiCards = useMemo((): {
    title: string;
    valueDisplay: string;
    priorDisplay: string;
    progress?: number;
    Icon: LucideIcon;
    iconShell: string;
    deltaDisplay?: string;
    tone?: 'up' | 'down' | 'neutral';
  }[] => {
    const priorSales = priorMonth?.salesTotal;
    const salesDelta =
      priorSales != null && current != null ? Math.round(current.salesTotal - priorSales) : null;
  const priorPct =
      priorMonth && priorMonth.targetTotal > 0
        ? Math.round((priorMonth.salesTotal / priorMonth.targetTotal) * 100)
        : null;

    return [
      {
        title: 'Reported revenue',
        valueDisplay: money(current?.salesTotal ?? 0),
        priorDisplay: monthLong(focus.year, focus.month),
        deltaDisplay:
          salesDelta != null && salesDelta !== 0
            ? `${salesDelta > 0 ? '+' : ''}${money(salesDelta)} vs prior month`
            : undefined,
        tone:
          salesDelta == null || salesDelta === 0
            ? 'neutral'
            : salesDelta > 0
              ? 'up'
              : 'down',
        Icon: DollarSign,
        iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
      },
      {
        title: 'Team target',
        valueDisplay: money(current?.targetTotal ?? 0),
        priorDisplay: `${current?.repsTotal ?? 0} rep targets`,
        Icon: Target,
        iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
      },
      {
        title: 'Target achieved',
        valueDisplay: `${salesPct}%`,
        priorDisplay:
          priorPct != null ? `${priorPct}% prior month` : 'Share of monthly target',
        progress: salesPct,
        Icon: TrendingUp,
        iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
      },
      {
        title: 'Remaining to target',
        valueDisplay: money(remaining),
        priorDisplay: 'Until team hits target',
        Icon: PiggyBank,
        iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
      },
    ];
  }, [current, focus, priorMonth, remaining, salesPct]);

  const lastUpdated = useMemo(() => {
    if (!current) return null;
    const stamps = current.rows
      .map((r) => r.updatedAt)
      .filter((t): t is string => Boolean(t))
      .map((t) => Date.parse(t))
      .filter((n) => Number.isFinite(n));
    if (!stamps.length) return null;
    return new Date(Math.max(...stamps)).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  }, [current]);

  const chartData = useMemo(() => {
    return trendMonths.map(({ year, month }, i) => {
      const data = monthQueries[i]?.data;
      return {
        label: monthLabel(year, month),
        reported: data?.salesTotal ?? 0,
        target: data?.targetTotal ?? 0,
        reportedLabel: moneyShort(data?.salesTotal ?? 0),
        targetLabel: moneyShort(data?.targetTotal ?? 0),
        coverage: data ? `${data.repsReported}/${data.repsTotal}` : ADMIN_EMPTY,
      };
    });
  }, [trendMonths, monthQueries]);

  const repRows = useMemo(() => {
    if (!current) return [];
    return [...current.rows].sort((a, b) => {
      if (a.exists !== b.exists) return a.exists ? -1 : 1;
      const pa = achievedPct(a.sales, a.target) ?? -1;
      const pb = achievedPct(b.sales, b.target) ?? -1;
      return pb - pa;
    });
  }, [current]);

  const visibleReps = showAllReps ? repRows : repRows.slice(0, TABLE_PREVIEW);

  const coverageLine = chartData.map((c) => `${c.label.split(' ')[0]} ${c.coverage}`).join(' · ');

  if (loading && !current) {
    return <RouteMorphLoading label="Loading sales results" variant="embedded" />;
  }

  if (current && current.repsTotal === 0) {
    return (
      <div className={cn(ENTERPRISE_SURFACE_STATIC, 'px-6 py-14 text-center')}>
        <p className="text-sn-base font-semibold text-[color:var(--t1)]">No sales reps to show</p>
        <p className="mt-2 text-sn-sm text-[color:var(--t2)]">
          Monthly revenue analytics include users with the sales rep role. Invite reps or widen the team filter.
        </p>
      </div>
    );
  }

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-team-sales-goals'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-team-goals'] });
  };

  return (
    <div className="space-y-6">
      <div
        className={cn(
          'flex flex-col gap-3 rounded-[14px] border border-[color:color-mix(in_oklab,var(--blue)_18%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))] px-4 py-3 sm:flex-row sm:items-center sm:justify-between',
        )}
      >
        <p className="inline-flex items-start gap-2 text-sn-sm text-[color:var(--t1)]">
          <Info className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
          Analytics is for aggregate patterns, not daily action queue.
        </p>
        <button
          type="button"
          onClick={() => setTargetsOpen(true)}
          className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 text-sn-xs font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
        >
          Manage targets
        </button>
      </div>

      <p className="text-sn-xs text-[color:var(--t2)]">
        Rep-entered revenue · {current?.repsReported ?? 0} of {current?.repsTotal ?? 0} reps reported
        {lastUpdated ? ` · Updated ${lastUpdated}` : ''}
        <span className="text-[color:var(--t3)]"> · {monthLong(focus.year, focus.month)}</span>
      </p>

      <section aria-label="Revenue summary">
        <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {kpiCards.map((card, i) => (
            <WorkspaceKpiStatisticCard
              key={card.title}
              title={card.title}
              valueDisplay={card.valueDisplay}
              priorDisplay={card.priorDisplay}
              progress={card.progress}
              deltaDisplay={card.deltaDisplay}
              tone={card.tone}
              density="compact"
              headerIcon={card.Icon}
              headerIconShellClassName={card.iconShell}
              motionDelayMs={70 + i * 75}
            />
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-6">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Revenue against target</h2>
          <p className="mt-1 text-sn-xs text-[color:var(--t2)]">
            vs {monthLabel(compare.year, compare.month)} team target
          </p>
          <div className="mt-4">
            <div
              className="h-4 w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t3)_14%,transparent)]"
              role="progressbar"
              aria-valuenow={salesPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-700"
                style={{ width: `${salesPct}%` }}
              />
            </div>
            <div className="mt-2 flex justify-between text-sn-xs tabular-nums text-[color:var(--t2)]">
              <span>{money(current?.salesTotal ?? 0)} reported</span>
              <span>{money(current?.targetTotal ?? 0)} target</span>
            </div>
          </div>
          <p className="mt-4 text-sn-xs text-[color:var(--t3)]">
            Includes all {current?.repsTotal ?? 0} rep targets; revenue reported by {current?.repsReported ?? 0} reps.
          </p>
        </section>

        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
          <ReportingCompletenessCard
            reported={current?.repsReported ?? 0}
            total={current?.repsTotal ?? 0}
            missing={missingReps}
            monthName={monthLong(focus.year, focus.month).split(' ')[0] ?? 'this month'}
          />
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:gap-6">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5 lg:col-span-2')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Monthly revenue trend</h2>
            <span className="flex flex-wrap gap-3 text-sn-xs text-[color:var(--t2)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-[color:var(--blue)]" aria-hidden />
                Reported revenue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="size-2 rounded-sm bg-[color:color-mix(in_oklab,var(--t3)_62%,var(--s2))]"
                  aria-hidden
                />
                Monthly target
              </span>
            </span>
          </div>
          <div className="mt-4 h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 16, right: 8, left: 0, bottom: 0 }} barGap={-10} barCategoryGap="22%">
                <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fill: 'var(--t3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => moneyShort(v)}
                  tick={{ fill: 'var(--t3)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip
                  cursor={false}
                  contentStyle={{
                    background: 'var(--s2)',
                    border: '1px solid var(--line2)',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                  formatter={(v: number, name: string) => [money(v), name === 'reported' ? 'Reported' : 'Target']}
                />
                <Bar
                  dataKey="target"
                  fill="var(--t2)"
                  fillOpacity={0.32}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={40}
                  name="Target"
                />
                <Bar
                  dataKey="reported"
                  fill="var(--blue)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={34}
                  name="Reported"
                  label={{ position: 'top', fontSize: 11, fill: 'var(--t2)', formatter: (v: number) => moneyShort(v) }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-3 text-sn-xs text-[color:var(--t3)]">Reporting coverage: {coverageLine}</p>
        </section>

        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Revenue by rep</h2>
          <p className="mt-1 text-sn-xs text-[color:var(--t2)]">{monthLong(focus.year, focus.month)}</p>
          {repRows.length === 0 ? (
            <p className="mt-6 text-sn-sm text-[color:var(--t2)]">No sales reps in this team filter yet.</p>
          ) : (
            <>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[280px] text-sn-sm">
                  <thead>
                    <tr className="border-b border-[color:var(--line)] text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                      {['Rep', 'Revenue', 'Target', 'Achieved'].map((h) => (
                        <th key={h} className="pb-2 pr-2 text-left font-semibold last:pr-0">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleReps.map((r) => {
                      const name = r.fullName?.trim() || r.email || 'Rep';
                      const pct = achievedPct(r.sales, r.target);
                      return (
                        <tr key={r.userId} className="border-b border-[color:var(--line)] last:border-0">
                          <td className="max-w-[7rem] truncate py-2.5 pr-2 font-medium text-[color:var(--t1)]" title={name}>
                            {name}
                          </td>
                          <td className="py-2.5 pr-2 tabular-nums text-[color:var(--t1)]">
                            {r.exists ? money(r.sales) : (
                              <span className="rounded-md bg-[color:var(--s3)] px-1.5 py-0.5 text-sn-xs text-[color:var(--t3)]">
                                Not reported
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pr-2 tabular-nums text-[color:var(--t2)]">{money(r.target)}</td>
                          <td className="py-2.5">
                            <AchievedPill pct={pct} reported={r.exists} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 text-sn-xs">
                <span className="text-[color:var(--t3)]">
                  Showing {visibleReps.length} of {repRows.length} reps
                </span>
                {repRows.length > TABLE_PREVIEW ? (
                  <button
                    type="button"
                    onClick={() => setShowAllReps((v) => !v)}
                    className="inline-flex items-center gap-1 font-semibold text-[color:var(--blue)] hover:underline"
                  >
                    {showAllReps ? 'Show fewer' : 'View all reps'}
                    <ArrowRight className="size-3.5" aria-hidden />
                  </button>
                ) : null}
              </div>
            </>
          )}
        </section>
      </div>

      <div className="flex flex-col gap-3 border-t border-[color:var(--line2)] pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-sn-xs text-[color:var(--t2)]">
          Revenue and targets match what reps enter on their dashboards. Missing entries show as not reported, not as
          zero revenue.
        </p>
        <Link href="/team" className="inline-flex items-center gap-1 text-sn-sm font-semibold text-[color:var(--blue)]">
          Open My Team
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      <AdminManageTargetsDrawer
        open={targetsOpen}
        onOpenChange={(open) => {
          setTargetsOpen(open);
          if (!open) invalidate();
        }}
        year={focus.year}
        month={focus.month}
      />
    </div>
  );
}

function ReportingCompletenessCard({
  reported,
  total,
  missing,
  monthName,
}: {
  reported: number;
  total: number;
  missing: number;
  monthName: string;
}) {
  const complete = missing === 0 && total > 0;
  return (
    <div className="flex h-full flex-col">
      <span
        className="mb-3 flex size-9 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--a)_14%,var(--s1))] text-[color:var(--a)]"
        aria-hidden
      >
        <Target className="size-4" strokeWidth={2.25} />
      </span>
      <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">Reporting completeness</p>
      <p className="mt-2 text-[clamp(1.35rem,2.4vw,1.75rem)] font-semibold tabular-nums text-[color:var(--t1)]">
        {reported} of {total} reps
      </p>
      <p className="mt-2 text-sn-sm leading-snug text-[color:var(--t1)]">
        {missing > 0
          ? `${missing} rep${missing === 1 ? ' has' : 's have'} not reported ${monthName} revenue.`
          : 'Every rep reported revenue this month.'}
      </p>
      <span
        className={cn(
          'mt-4 inline-flex w-fit rounded-lg px-3 py-1.5 text-sn-xs font-semibold',
          complete
            ? 'bg-[color:var(--gt)] text-[color:var(--g)]'
            : 'bg-[color:var(--at)] text-[color:var(--a)]',
        )}
      >
        {complete ? 'Fully reported' : 'Incomplete reporting'}
      </span>
    </div>
  );
}
