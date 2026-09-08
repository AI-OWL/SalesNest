'use client';

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Crosshair, Target } from 'lucide-react';
import {
  CardHeading,
  CHART_AXIS,
  CHART_GRID,
  CHART_H,
  ChartTooltip,
  ToneChip,
} from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  PeopleKpiRow,
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  teamTableDataRowClass,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import {
  formatMoneyShort,
  type RevenueFinancialsModel,
  type RevenuePeriod,
  type TrendDirection,
} from '@/features/owner-portfolio/revenue-financials/model';

const PERIODS: { id: RevenuePeriod; label: string }[] = [
  { id: 'month', label: 'This month' },
  { id: 'quarter', label: 'Quarter' },
  { id: 'ytd', label: 'YTD' },
];

function TrendArrow({ trend }: { trend: TrendDirection }) {
  if (trend === 'up') {
    return (
      <span className="inline-flex items-center gap-1 text-[color:var(--g)]">
        <ArrowUpRight className="size-3.5" aria-hidden />
        Up
      </span>
    );
  }
  if (trend === 'down') {
    return (
      <span className="inline-flex items-center gap-1 text-[color:var(--r)]">
        <ArrowDownRight className="size-3.5" aria-hidden />
        Down
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[color:var(--t3)]">
      <ArrowRight className="size-3.5" aria-hidden />
      Flat
    </span>
  );
}

function moneyAxis(v: number) {
  return formatMoneyShort(v);
}

export function RevenueVsTargetTab({ model }: { model: RevenueFinancialsModel }) {
  const [period, setPeriod] = useState<RevenuePeriod>('month');
  const rows = model.revenueVsTarget[period];
  const paged = usePeoplePagedRows(rows);

  const chartData = useMemo(
    () =>
      [...rows]
        .sort((a, b) => b.actual - a.actual)
        .map((r) => ({
          store: r.store.length > 14 ? `${r.store.slice(0, 12)}…` : r.store,
          full: r.store,
          actual: r.actual,
          target: r.target,
        })),
    [rows],
  );

  const portfolioActual = rows.reduce((s, r) => s + r.actual, 0);
  const portfolioTarget = rows.reduce((s, r) => s + r.target, 0);
  const portfolioVar =
    portfolioTarget > 0
      ? Math.round(((portfolioActual - portfolioTarget) / portfolioTarget) * 1000) / 10
      : 0;
  const ahead = rows.filter((r) => r.variancePct >= 0).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] text-[color:var(--t2)]">
          Actual vs. target by store — the money view owners already run in their heads, tied to
          readiness-driven performance.
        </p>
        <div
          className="inline-flex rounded-md border border-[color:var(--line2)] bg-[color:var(--s4)] p-0.5"
          role="tablist"
          aria-label="Revenue period"
        >
          {PERIODS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={period === opt.id}
              onClick={() => setPeriod(opt.id)}
              className={cn(
                'rounded-[6px] px-3 py-1.5 text-[12px] font-medium transition-colors',
                period === opt.id
                  ? 'bg-[color:var(--s3)] text-[color:var(--t1)] ring-1 ring-[color:var(--line)]'
                  : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Portfolio actual',
            value: formatMoneyShort(portfolioActual),
            caption: PERIODS.find((p) => p.id === period)?.label ?? period,
            icon: Target,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          },
          {
            title: 'vs target',
            value: `${portfolioVar >= 0 ? '+' : ''}${portfolioVar}%`,
            caption: formatMoneyShort(portfolioTarget) + ' target',
            icon: Crosshair,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
            valueClassName:
              portfolioVar >= 0 ? 'text-[color:var(--g)]' : 'text-[color:var(--r)]',
          },
          {
            title: 'Stores ahead',
            value: `${ahead}/${rows.length}`,
            caption: 'At or above target',
            icon: ArrowUpRight,
            iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
          },
        ]}
      />

      <PeoplePanel>
        <CardHeading
          icon={Target}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
          title="Actual vs target by store"
          subtitle="Grouped bars — actual revenue against the period target."
        />
        {chartData.length === 0 ? (
          <p className="mt-8 py-10 text-center text-[13px] text-[color:var(--t2)]">
            No store revenue data in this portfolio snapshot.
          </p>
        ) : (
          <div className={`mt-4 w-full ${CHART_H.lg}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
                <CartesianGrid {...CHART_GRID} />
                <XAxis dataKey="store" {...CHART_AXIS} interval={0} angle={-28} textAnchor="end" height={58} />
                <YAxis {...CHART_AXIS} tickFormatter={moneyAxis} width={56} />
                <Tooltip content={<ChartTooltip titleKey="full" />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="target" name="Target" fill="var(--line)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actual" name="Actual" fill="var(--blue)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </PeoplePanel>

      <PeoplePagedTableShell
        icon={Target}
        iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
        title="Store variance"
        subtitle="Target, actual, variance %, and recent trend."
        columns={
          <>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>Target</TeamTableHeadCell>
            <TeamTableHeadCell>Actual</TeamTableHeadCell>
            <TeamTableHeadCell>Variance %</TeamTableHeadCell>
            <TeamTableHeadCell>Trend</TeamTableHeadCell>
          </>
        }
        colSpan={5}
        empty="No stores to compare for this period."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[720px]"
      >
        {paged.slice.map((row) => (
          <tr key={row.store} className={teamTableDataRowClass()}>
            <TeamTableCell compact className="font-medium">
              {row.store}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {formatMoneyShort(row.target)}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums font-medium">
              {formatMoneyShort(row.actual)}
            </TeamTableCell>
            <TeamTableCell compact>
              <ToneChip tone={row.variancePct >= 0 ? 'green' : row.variancePct > -8 ? 'amber' : 'red'}>
                {row.variancePct >= 0 ? '+' : ''}
                {row.variancePct}%
              </ToneChip>
            </TeamTableCell>
            <TeamTableCell compact>
              <TrendArrow trend={row.trend} />
            </TeamTableCell>
          </tr>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
