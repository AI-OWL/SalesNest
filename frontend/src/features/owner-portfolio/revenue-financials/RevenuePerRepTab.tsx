'use client';

import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Building2, Gauge, Users } from 'lucide-react';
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
  teamTableDataRowClass,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import {
  formatMoneyShort,
  type RevenueFinancialsModel,
} from '@/features/owner-portfolio/revenue-financials/model';

type ViewMode = 'store' | 'rep';

type SparkPoint = {
  idx: number;
  label: string;
  short: string;
  store: string;
  revenuePerRep: number;
  flagged: boolean;
  headcount: number;
};

function RankSparkTooltip({
  active,
  payload,
  view,
}: {
  active?: boolean;
  payload?: Array<{ payload: SparkPoint }>;
  view: ViewMode;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]!.payload;
  return (
    <div className="min-w-[168px] rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.16)]">
      <p className="text-[13px] font-semibold text-[color:var(--t1)]">{row.label}</p>
      <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
        {view === 'store' ? `${row.headcount} FTE` : row.store}
        {row.flagged ? ' · efficiency flag' : ''}
      </p>
      <p className="mt-1.5 text-[12.5px] text-[color:var(--t2)]">
        Revenue / rep{' '}
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">
          {formatMoneyShort(row.revenuePerRep)}
        </span>
      </p>
    </div>
  );
}

function SparkDot(props: {
  cx?: number;
  cy?: number;
  payload?: SparkPoint;
}) {
  const { cx = 0, cy = 0, payload } = props;
  if (cx == null || cy == null || !payload) return null;
  return (
    <g>
      {payload.flagged ? (
        <circle cx={cx} cy={cy} r={9} fill="var(--a)" fillOpacity={0.22} />
      ) : null}
      <circle
        cx={cx}
        cy={cy}
        r={payload.flagged ? 5.5 : 4}
        fill={payload.flagged ? 'var(--a)' : 'var(--blue)'}
        stroke="var(--s3)"
        strokeWidth={2}
      />
    </g>
  );
}

export function RevenuePerRepTab({ model }: { model: RevenueFinancialsModel }) {
  const [view, setView] = useState<ViewMode>('store');
  const rows = view === 'store' ? model.revenuePerRepByStore : model.revenuePerRepByRep;
  const flagged = rows.filter((r) => r.efficiencyFlag);
  const paged = usePeoplePagedRows(rows);

  const chartData = useMemo<SparkPoint[]>(
    () =>
      rows.slice(0, 14).map((r, i) => ({
        idx: i + 1,
        label: r.label,
        short: r.label.length > 10 ? `${r.label.slice(0, 9)}…` : r.label,
        store: r.store,
        revenuePerRep: r.revenuePerRep,
        flagged: r.efficiencyFlag,
        headcount: r.headcount,
      })),
    [rows],
  );

  const top = rows[0];
  const bottom = rows[rows.length - 1];
  const portfolioLine = model.portfolioRevenuePerRep;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] text-[color:var(--t2)]">
          Efficiency, not just raw revenue: ranked highest to lowest, with flags where headcount is
          high but per-rep output lags the portfolio.
        </p>
        <div
          className="inline-flex rounded-md border border-[color:var(--line2)] bg-[color:var(--s4)] p-0.5"
          role="tablist"
          aria-label="Revenue per rep view"
        >
          {(
            [
              { id: 'store' as const, label: 'By store', icon: Building2 },
              { id: 'rep' as const, label: 'By rep', icon: Users },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={view === opt.id}
              onClick={() => setView(opt.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-[12px] font-medium transition-colors',
                view === opt.id
                  ? 'bg-[color:var(--s3)] text-[color:var(--t1)] ring-1 ring-[color:var(--line)]'
                  : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              <opt.icon className="size-3.5 opacity-80" aria-hidden />
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Portfolio / FTE',
            value: formatMoneyShort(model.portfolioRevenuePerRep),
            caption: 'Avg monthly revenue per rep',
            icon: Gauge,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          },
          {
            title: 'Top performer',
            value: top ? formatMoneyShort(top.revenuePerRep) : '—',
            caption: top?.label ?? '—',
            icon: Users,
            iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
          },
          {
            title: 'Efficiency flags',
            value: String(flagged.length),
            caption:
              view === 'store'
                ? 'High headcount · low per-rep output'
                : 'Below 75% of portfolio avg',
            icon: AlertTriangle,
            iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
            valueClassName: flagged.length > 0 ? 'text-[color:var(--a)]' : undefined,
          },
        ]}
      />

      <PeoplePanel>
        <CardHeading
          icon={Gauge}
          iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
          title={view === 'store' ? 'Revenue per FTE by store' : 'Revenue per rep'}
          subtitle="Rank sparkline: highest → lowest. Amber points = efficiency flags. Dashed = portfolio avg."
        />
        {chartData.length === 0 ? (
          <p className="mt-8 py-10 text-center text-[13px] text-[color:var(--t2)]">
            Not enough roster data to rank revenue per rep yet.
          </p>
        ) : (
          <div className={cn('mt-4 w-full', CHART_H.lg)}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 12, right: 16, left: 4, bottom: 8 }}>
                <defs>
                  <linearGradient id="revPerRepFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.28} />
                    <stop offset="70%" stopColor="var(--blue)" stopOpacity={0.06} />
                    <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke={CHART_GRID.stroke}
                  strokeDasharray="3 6"
                  vertical={false}
                  strokeOpacity={0.7}
                />
                <XAxis
                  dataKey="short"
                  interval={0}
                  {...CHART_AXIS}
                  tickMargin={10}
                  height={42}
                />
                <YAxis
                  {...CHART_AXIS}
                  width={52}
                  tickFormatter={(v) => formatMoneyShort(Number(v))}
                />
                <Tooltip content={<RankSparkTooltip view={view} />} cursor={false} />
                {portfolioLine > 0 ? (
                  <ReferenceLine
                    y={portfolioLine}
                    stroke="var(--t3)"
                    strokeDasharray="5 4"
                    strokeWidth={1.25}
                  />
                ) : null}
                <Area
                  type="monotone"
                  dataKey="revenuePerRep"
                  fill="url(#revPerRepFill)"
                  stroke="none"
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="revenuePerRep"
                  stroke="var(--blue)"
                  strokeWidth={2.25}
                  dot={(dotProps) => <SparkDot {...dotProps} />}
                  activeDot={false}
                  isAnimationActive
                  animationDuration={600}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
        {bottom && top && top.revenuePerRep > 0 ? (
          <p className="mt-3 text-[12px] text-[color:var(--t2)]">
            Spread: top is{' '}
            <span className="font-medium text-[color:var(--t1)]">
              {(top.revenuePerRep / Math.max(1, bottom.revenuePerRep)).toFixed(1)}×
            </span>{' '}
            the lowest {view === 'store' ? 'store' : 'rep'} in view.
          </p>
        ) : null}
      </PeoplePanel>

      <PeoplePagedTableShell
        icon={Users}
        iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
        title={view === 'store' ? 'Store efficiency' : 'Rep ranking'}
        subtitle="Full ranked list with headcount and efficiency flags."
        columns={
          <>
            <TeamTableHeadCell>#</TeamTableHeadCell>
            <TeamTableHeadCell>{view === 'store' ? 'Store' : 'Rep'}</TeamTableHeadCell>
            {view === 'rep' ? <TeamTableHeadCell>Store</TeamTableHeadCell> : null}
            {view === 'store' ? <TeamTableHeadCell>Headcount</TeamTableHeadCell> : null}
            <TeamTableHeadCell>Revenue / rep</TeamTableHeadCell>
            <TeamTableHeadCell>Flag</TeamTableHeadCell>
          </>
        }
        colSpan={view === 'store' ? 5 : 5}
        empty="No rows to rank."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[680px]"
      >
        {paged.slice.map((row, i) => {
          const rank = (paged.page - 1) * paged.pageSize + i + 1;
          return (
            <tr key={row.id} className={teamTableDataRowClass()}>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {rank}
              </TeamTableCell>
              <TeamTableCell compact className="font-medium">
                <span className="inline-flex items-center gap-2">
                  {row.efficiencyFlag ? (
                    <span
                      className="size-1.5 shrink-0 rounded-full bg-[color:var(--a)]"
                      aria-hidden
                    />
                  ) : null}
                  {row.label}
                </span>
              </TeamTableCell>
              {view === 'rep' ? (
                <TeamTableCell compact className="text-[color:var(--t2)]">
                  {row.store}
                </TeamTableCell>
              ) : null}
              {view === 'store' ? (
                <TeamTableCell compact className="tabular-nums">
                  {row.headcount}
                </TeamTableCell>
              ) : null}
              <TeamTableCell compact className="tabular-nums font-medium">
                {formatMoneyShort(row.revenuePerRep)}
              </TeamTableCell>
              <TeamTableCell compact>
                {row.efficiencyFlag ? (
                  <ToneChip tone="amber">Efficiency</ToneChip>
                ) : (
                  <span className="text-[12px] text-[color:var(--t2)]">—</span>
                )}
              </TeamTableCell>
            </tr>
          );
        })}
      </PeoplePagedTableShell>
    </div>
  );
}
