'use client';

import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Crosshair, Target } from 'lucide-react';
import {
  CardHeading,
  CHART_AXIS,
  CHART_GRID,
  CHART_H,
  ToneChip,
} from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  PeopleKpiRow,
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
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
      <span className="inline-flex items-center gap-1 text-[12px] text-[color:var(--t2)]">
        <ArrowUpRight className="size-3.5 opacity-80" aria-hidden />
        improving
      </span>
    );
  }
  if (trend === 'down') {
    return (
      <span className="inline-flex items-center gap-1 text-[12px] text-[color:var(--t2)]">
        <ArrowDownRight className="size-3.5 opacity-80" aria-hidden />
        declining
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[12px] text-[color:var(--t2)]">
      <ArrowRight className="size-3.5 opacity-80" aria-hidden />
      flat
    </span>
  );
}

type ParityPoint = {
  store: string;
  x: number;
  y: number;
  target: number;
  actual: number;
  variancePct: number;
};

function ParityTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ParityPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]!.payload;
  const ahead = row.actual >= row.target;
  return (
    <div className="min-w-[176px] rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.16)]">
      <p className="text-[13px] font-semibold text-[color:var(--t1)]">{row.store}</p>
      <div className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-[12.5px]">
        <span className="text-[color:var(--t2)]">Target</span>
        <span className="text-right font-semibold tabular-nums text-[color:var(--t1)]">
          {formatMoneyShort(row.target)}
        </span>
        <span className="text-[color:var(--t2)]">Actual</span>
        <span className="text-right font-semibold tabular-nums text-[color:var(--t1)]">
          {formatMoneyShort(row.actual)}
        </span>
        <span className="text-[color:var(--t2)]">Variance</span>
        <span
          className={cn(
            'text-right font-semibold tabular-nums',
            ahead ? 'text-[color:var(--g)]' : 'text-[color:var(--r)]',
          )}
        >
          {row.variancePct >= 0 ? '+' : ''}
          {row.variancePct}%
        </span>
      </div>
    </div>
  );
}

function ParityDot(props: { cx?: number; cy?: number; payload?: ParityPoint }) {
  const { cx = 0, cy = 0, payload } = props;
  if (cx == null || cy == null || !payload) return null;
  return (
    <g>
      <circle cx={cx} cy={cy} r={10} fill="var(--blue)" fillOpacity={0.14} />
      <circle
        cx={cx}
        cy={cy}
        r={5.5}
        fill="var(--blue)"
        stroke="var(--s3)"
        strokeWidth={2}
      />
    </g>
  );
}

export function RevenueVsTargetTab({ model }: { model: RevenueFinancialsModel }) {
  const [period, setPeriod] = useState<RevenuePeriod>('month');
  const rows = model.revenueVsTarget[period];
  const paged = usePeoplePagedRows(rows);

  const points = useMemo<ParityPoint[]>(
    () =>
      rows.map((r) => ({
        store: r.store,
        x: r.target,
        y: r.actual,
        target: r.target,
        actual: r.actual,
        variancePct: r.variancePct,
      })),
    [rows],
  );

  const axisMax = useMemo(() => {
    const peak = Math.max(...points.flatMap((p) => [p.target, p.actual]), 1);
    return Math.ceil(peak * 1.08);
  }, [points]);

  const portfolioActual = rows.reduce((s, r) => s + r.actual, 0);
  const portfolioTarget = rows.reduce((s, r) => s + r.target, 0);
  const portfolioVar =
    portfolioTarget > 0
      ? Math.round(((portfolioActual - portfolioTarget) / portfolioTarget) * 1000) / 10
      : 0;
  const aheadCount = rows.filter((r) => r.variancePct >= 0).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] text-[color:var(--t2)]">
          Actual vs target by store: the money view owners already run in their heads, tied to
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
            value: `${aheadCount}/${rows.length}`,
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
          subtitle="Parity scatter: above the diagonal beats target, below misses."
        />
        {points.length === 0 ? (
          <p className="mt-8 py-10 text-center text-[13px] text-[color:var(--t2)]">
            No store revenue data in this portfolio snapshot.
          </p>
        ) : (
          <div className={cn('relative mt-4 w-full', CHART_H.lg)}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 16, right: 20, left: 8, bottom: 28 }}>
                <CartesianGrid
                  stroke={CHART_GRID.stroke}
                  strokeDasharray="3 6"
                  strokeOpacity={0.65}
                />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Target"
                  domain={[0, axisMax]}
                  {...CHART_AXIS}
                  tickFormatter={(v) => formatMoneyShort(Number(v))}
                  tickMargin={10}
                  label={{
                    value: 'Target →',
                    position: 'insideBottom',
                    offset: -14,
                    fill: 'var(--t2)',
                    fontSize: 11,
                    fontWeight: 500,
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="Actual"
                  domain={[0, axisMax]}
                  {...CHART_AXIS}
                  width={56}
                  tickFormatter={(v) => formatMoneyShort(Number(v))}
                  label={{
                    value: 'Actual →',
                    angle: -90,
                    position: 'insideLeft',
                    offset: 4,
                    fill: 'var(--t2)',
                    fontSize: 11,
                    fontWeight: 500,
                  }}
                />
                <ZAxis range={[64, 64]} />
                <Tooltip
                  content={<ParityTooltip />}
                  cursor={{
                    strokeDasharray: '4 4',
                    stroke: 'color-mix(in oklab, var(--t1) 18%, transparent)',
                  }}
                />
                <ReferenceLine
                  segment={[
                    { x: 0, y: 0 },
                    { x: axisMax, y: axisMax },
                  ]}
                  stroke="var(--t3)"
                  strokeOpacity={0.45}
                  strokeDasharray="5 5"
                  strokeWidth={1.25}
                />
                <Scatter
                  name="Stores"
                  data={points}
                  isAnimationActive
                  animationDuration={550}
                  shape={(props: unknown) => (
                    <ParityDot
                      {...(props as { cx?: number; cy?: number; payload?: ParityPoint })}
                    />
                  )}
                />
              </ScatterChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute right-[16%] top-[20%] select-none">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)] opacity-70">
                Ahead
              </span>
            </div>
            <div className="pointer-events-none absolute bottom-[30%] left-[24%] select-none">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)] opacity-70">
                Behind
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-[11.5px] text-[color:var(--t2)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[color:var(--blue)]" />
                Store
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-px w-5 border-t border-dashed border-[color:var(--t3)]" />
                On target (y = x)
              </span>
            </div>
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
        {paged.slice.map((row, i) => (
          <TeamTableDataRow key={row.store} index={i}>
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
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
