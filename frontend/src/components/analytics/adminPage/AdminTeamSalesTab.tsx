'use client';

import { useMemo, useState } from 'react';
import { keepPreviousData, useQueries, useQueryClient } from '@tanstack/react-query';
import { useReducedMotion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Link from 'next/link';
import { ArrowRight, Info, Target } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { Skeleton } from '@/components/analytics/ui/Skeleton';
import { CountUp } from '@/components/analytics/ui/CountUp';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { ScrollPop } from '@/components/ui/scroll-pop';
import { analyticsRangeBounds, type AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import {
  fetchTeamMonthlyGoals,
  parseTeamMonthlyGoal,
} from '@/features/home/adminTeamGoalsApi';
import { AdminManageTargetsDrawer } from '@/components/workspace/AdminManageTargetsDrawer';
import { useAuthStore } from '@/store/authStore';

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
  if (!reported || pct == null) {
    return <span className="text-sn-sm tabular-nums text-[color:var(--t3)]">—</span>;
  }
  const tone =
    pct >= 100
      ? 'bg-[color:var(--gt)] text-[color:var(--g)]'
      : pct >= 85
        ? 'bg-[color:color-mix(in_oklab,var(--g)_14%,var(--s1))] text-[color:var(--g)]'
        : 'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s1))] text-[color:var(--r)]';
  return (
    <span className={cn('inline-flex rounded-lg px-2 py-0.5 text-sn-xs font-semibold tabular-nums', tone)}>
      {pct}%
    </span>
  );
}

function SalesKpiCell({
  label,
  value,
  caption,
  pill,
}: {
  label?: string;
  value: string;
  caption?: string;
  pill?: 'good' | 'warn' | 'bad';
}) {
  const pillClass =
    pill === 'warn'
      ? 'bg-[color:var(--at)] text-[color:var(--a)]'
      : pill === 'bad'
        ? 'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s1))] text-[color:var(--r)]'
        : 'bg-[color:var(--gt)] text-[color:var(--g)]';
  return (
    <div className="flex min-h-[108px] flex-col justify-center gap-1.5 px-5 py-4">
      {label ? (
        <p className="text-sn-sm font-medium text-[color:var(--t2)]">{label}</p>
      ) : (
        <span className="sr-only">Remaining to target</span>
      )}
      {pill ? (
        <span className={cn('inline-flex w-fit rounded-lg px-2.5 py-1 text-[1.15rem] font-semibold tabular-nums', pillClass)}>
          <CountUp value={value} />
        </span>
      ) : (
        <p className="text-[clamp(1.45rem,2.2vw,1.85rem)] font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
          {value === '—' ? value : <CountUp value={value} />}
        </p>
      )}
      {caption ? <p className="text-sn-xs text-[color:var(--t3)]">{caption}</p> : null}
    </div>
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
      placeholderData: keepPreviousData,
    })),
  });

  const loading = monthQueries.some((q) => q.isPending && !q.data);
  const current = monthQueries[2]?.data;
  const teamAchievedPct = useMemo(() => {
    if (!current || current.targetTotal <= 0) return null;
    return Math.round((current.salesTotal / current.targetTotal) * 100);
  }, [current]);
  const barPct = teamAchievedPct == null ? 0 : Math.min(100, Math.max(0, teamAchievedPct));

  const remaining = current ? Math.max(0, current.targetTotal - current.salesTotal) : 0;
  const missingReps = current ? current.repsTotal - current.repsReported : 0;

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
        coverage: data ? `${data.repsReported}/${data.repsTotal}` : '—',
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

  const refreshing = monthQueries.some((q) => q.isFetching && Boolean(q.data));
  const reduceMotion = useReducedMotion() ?? false;

  if (loading && !current) {
    return (
      <div className="space-y-5">
        <RouteMorphLoading label="Loading sales results" variant="embedded" />
        <Skeleton className="h-14 w-full rounded-[14px]" />
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'grid grid-cols-2 overflow-hidden xl:grid-cols-4')}>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="space-y-3 p-4">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-8 w-28" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-44 w-full rounded-[14px]" />
          <Skeleton className="h-44 w-full rounded-[14px]" />
        </div>
      </div>
    );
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
    <div className={cn('space-y-4 transition-opacity duration-200', refreshing && 'opacity-[0.88]')}>
      <div
        className="flex flex-col gap-3 rounded-[14px] border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <p className="inline-flex items-start gap-2 text-sn-sm text-[color:var(--t1)]">
          <Info className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
          Analytics is for aggregate patterns, not a daily action queue.
        </p>
        <button
          type="button"
          onClick={() => setTargetsOpen(true)}
          className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 text-sn-xs font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
        >
          Manage targets
        </button>
      </div>

      <p className="inline-flex items-start gap-2 text-sn-xs text-[color:var(--t2)]">
        <Info className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
        <span>
          Rep-entered revenue · {current?.repsReported ?? 0} of {current?.repsTotal ?? 0} reps reported
          {lastUpdated ? ` · Updated ${lastUpdated}` : ''}
        </span>
      </p>

      <section aria-label="Revenue summary" className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          <div className="border-[color:var(--line2)]">
            <SalesKpiCell label="Reported revenue" value={money(current?.salesTotal ?? 0)} />
          </div>
          <div className="border-t border-[color:var(--line2)] sm:border-l sm:border-t-0">
            <SalesKpiCell label="Team target" value={money(current?.targetTotal ?? 0)} />
          </div>
          <div className="border-t border-[color:var(--line2)] sm:border-l-0 xl:border-l xl:border-t-0">
            <SalesKpiCell
              label="Target achieved"
              value={teamAchievedPct == null ? '—' : `${teamAchievedPct}%`}
              pill={
                teamAchievedPct == null
                  ? undefined
                  : teamAchievedPct >= 80
                    ? 'good'
                    : teamAchievedPct >= 50
                      ? 'warn'
                      : 'bad'
              }
            />
          </div>
          <div className="border-t border-[color:var(--line2)] sm:border-l xl:border-t-0">
            <SalesKpiCell value={money(remaining)} caption="remaining to target" />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <ScrollPop delayMs={0} className="h-full min-w-0">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'h-full p-5')}>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Revenue against target</h2>
          <div className="mt-4">
            <div
              className="relative h-10 w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t3)_14%,transparent)]"
              role="progressbar"
              aria-valuenow={barPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Revenue against target"
            >
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-700 motion-reduce:transition-none"
                style={{ width: `${barPct}%` }}
              />
              <span
                className={cn(
                  'pointer-events-none absolute inset-0 flex items-center justify-center text-sn-sm font-semibold tabular-nums',
                  barPct >= 50 ? 'text-white' : 'text-[color:var(--t1)]',
                )}
              >
                {teamAchievedPct == null ? '—' : `${teamAchievedPct}%`}
              </span>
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
        </ScrollPop>

        <ScrollPop delayMs={70} className="h-full min-w-0">
        <section
          className={cn(
            'h-full rounded-[14px] border border-[color:var(--line2)] p-5',
            missingReps > 0 ? 'bg-[color:var(--at)]' : 'bg-[color:var(--gt)]',
          )}
        >
          <ReportingCompletenessCard
            reported={current?.repsReported ?? 0}
            total={current?.repsTotal ?? 0}
            missing={missingReps}
            monthName={monthLong(focus.year, focus.month).split(' ')[0] ?? 'this month'}
          />
        </section>
        </ScrollPop>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ScrollPop delayMs={80} className="h-full min-w-0 lg:col-span-2">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'h-full p-5')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Monthly revenue trend</h2>
            <span className="flex flex-wrap gap-3 text-sn-xs text-[color:var(--t2)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-[color:var(--blue)]" aria-hidden />
                Reported revenue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-sm bg-[color:color-mix(in_oklab,var(--t3)_45%,var(--s3))]"
                  aria-hidden
                />
                Monthly target
              </span>
            </span>
          </div>
          <div className="mt-4 h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 22, right: 8, left: 0, bottom: 0 }} barGap={6} barCategoryGap="28%">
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
                  formatter={(v: number, name: string) => {
                    const key = String(name ?? '').toLowerCase();
                    const label = key.includes('report') ? 'Reported' : 'Target';
                    return [money(v), label];
                  }}
                />
                <Bar
                  dataKey="reported"
                  fill="var(--blue)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                  name="Reported"
                  isAnimationActive={!reduceMotion}
                >
                  <LabelList
                    dataKey="reportedLabel"
                    position="top"
                    offset={6}
                    style={{ fill: 'var(--t1)', fontSize: 11, fontWeight: 600 }}
                  />
                </Bar>
                <Bar
                  dataKey="target"
                  fill="color-mix(in oklab, var(--t3) 42%, var(--s3))"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                  name="Target"
                  isAnimationActive={!reduceMotion}
                >
                  <LabelList
                    dataKey="targetLabel"
                    position="top"
                    offset={6}
                    style={{ fill: 'var(--t2)', fontSize: 11, fontWeight: 600 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-3 text-sn-xs text-[color:var(--t3)]">Reporting coverage: {coverageLine}</p>
        </section>
        </ScrollPop>

        <ScrollPop delayMs={140} className="h-full min-w-0">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'h-full p-5')}>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Revenue by rep</h2>
          {repRows.length === 0 ? (
            <p className="mt-6 text-sn-sm text-[color:var(--t2)]">No sales reps in this team filter yet.</p>
          ) : (
            <>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[280px] text-sn-sm">
                  <thead>
                    <tr className="border-b border-[color:var(--line)] text-sn-xs font-medium text-[color:var(--t3)]">
                      {['Rep', 'Revenue', 'Target', 'Achieved'].map((h) => (
                        <th key={h} className="pb-2 pr-2 text-left font-medium last:pr-0">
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
                          <td className="max-w-[9rem] truncate py-3 pr-2 font-medium text-[color:var(--t1)]" title={name}>
                            {name}
                          </td>
                          <td className="py-3 pr-2 tabular-nums text-[color:var(--t1)]">
                            {r.exists ? money(r.sales) : (
                              <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs text-[color:var(--t3)]">
                                Not reported
                              </span>
                            )}
                          </td>
                          <td className="py-3 pr-2 tabular-nums text-[color:var(--t2)]">{money(r.target)}</td>
                          <td className="py-3">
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
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-[color:var(--blue)] hover:bg-[color:var(--s3)]/60 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
                  >
                    {showAllReps ? 'Show fewer' : 'View all reps'}
                    <ArrowRight className="size-3.5" aria-hidden />
                  </button>
                ) : null}
              </div>
            </>
          )}
        </section>
        </ScrollPop>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="inline-flex max-w-3xl items-start gap-2 text-sn-xs leading-relaxed text-[color:var(--t2)]">
          <Info className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
          <span>
            Revenue and targets match what reps enter on their dashboards. Missing entries show as not
            reported, not as zero revenue.
          </span>
        </p>
        <Link
          href="/team"
          className="inline-flex shrink-0 items-center gap-1 rounded-md text-sn-sm font-semibold text-[color:var(--blue)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
        >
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
        className={cn(
          'mb-3 flex size-10 items-center justify-center rounded-full',
          complete
            ? 'bg-[color:color-mix(in_oklab,var(--g)_18%,var(--s1))] text-[color:var(--g)]'
            : 'bg-[color:color-mix(in_oklab,var(--a)_18%,var(--s1))] text-[color:var(--a)]',
        )}
        aria-hidden
      >
        <Target className="size-5" strokeWidth={2.25} />
      </span>
      <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Reporting completeness</p>
      <p className="mt-2 text-[clamp(1.45rem,2.4vw,1.85rem)] font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
        {reported} of {total} reps
      </p>
      <p className="mt-2 text-sn-sm leading-snug text-[color:var(--t2)]">
        {missing > 0
          ? `${missing} rep${missing === 1 ? ' has' : 's have'} not reported ${monthName} revenue.`
          : 'Every rep reported revenue this month.'}
      </p>
      <span
        className={cn(
          'mt-4 inline-flex w-fit rounded-lg px-3 py-1.5 text-sn-xs font-semibold',
          complete
            ? 'bg-[color:var(--gt)] text-[color:var(--g)]'
            : 'bg-[color:color-mix(in_oklab,var(--a)_22%,var(--s1))] text-[color:var(--a)]',
        )}
      >
        {complete ? 'Fully reported' : 'Incomplete reporting'}
      </span>
    </div>
  );
}
