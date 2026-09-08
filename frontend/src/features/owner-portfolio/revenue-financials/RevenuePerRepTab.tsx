'use client';

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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

function MoneyPerRepTooltip({
  active,
  payload,
  view,
}: {
  active?: boolean;
  payload?: Array<{
    payload: {
      full: string;
      store: string;
      headcount: number;
      revenuePerRep: number;
    };
  }>;
  view: ViewMode;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]!.payload;
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
      <p className="text-[12.5px] font-semibold text-[color:var(--t1)]">{row.full}</p>
      <p className="mt-0.5 text-[11.5px] text-[color:var(--t3)]">
        {view === 'store' ? `${row.headcount} FTE` : row.store}
      </p>
      <p className="mt-1.5 text-[12px] text-[color:var(--t2)]">
        Revenue / rep{' '}
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">
          {formatMoneyShort(row.revenuePerRep)}
        </span>
      </p>
    </div>
  );
}

export function RevenuePerRepTab({ model }: { model: RevenueFinancialsModel }) {
  const [view, setView] = useState<ViewMode>('store');
  const rows = view === 'store' ? model.revenuePerRepByStore : model.revenuePerRepByRep;
  const flagged = rows.filter((r) => r.efficiencyFlag);
  const paged = usePeoplePagedRows(rows);

  const chartData = useMemo(
    () =>
      rows.slice(0, 12).map((r) => ({
        label: r.label.length > 16 ? `${r.label.slice(0, 14)}…` : r.label,
        full: r.label,
        store: r.store,
        revenuePerRep: r.revenuePerRep,
        flagged: r.efficiencyFlag,
        headcount: r.headcount,
      })),
    [rows],
  );

  const top = rows[0];
  const bottom = rows[rows.length - 1];

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] text-[color:var(--t2)]">
          Efficiency, not just raw revenue — ranked highest to lowest, with flags where headcount is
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
          iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
          title={view === 'store' ? 'Revenue per FTE by store' : 'Revenue per rep'}
          subtitle="Ranked highest → lowest. Amber bars mark efficiency flags."
        />
        {chartData.length === 0 ? (
          <p className="mt-8 py-10 text-center text-[13px] text-[color:var(--t2)]">
            Not enough roster data to rank revenue per rep yet.
          </p>
        ) : (
          <div className={`mt-4 w-full ${CHART_H.lg}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
              >
                <CartesianGrid {...CHART_GRID} horizontal={false} />
                <XAxis type="number" {...CHART_AXIS} tickFormatter={(v) => formatMoneyShort(Number(v))} />
                <YAxis type="category" dataKey="label" {...CHART_AXIS} width={110} />
                <Tooltip content={<MoneyPerRepTooltip view={view} />} />
                <Bar dataKey="revenuePerRep" name="Revenue / rep" radius={[0, 4, 4, 0]}>
                  {chartData.map((d) => (
                    <Cell
                      key={d.full}
                      fill={d.flagged ? 'var(--a)' : 'var(--blue)'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        {bottom && top && top.revenuePerRep > 0 ? (
          <p className="mt-3 text-[12px] text-[color:var(--t3)]">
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
              <TeamTableCell compact className="tabular-nums text-[color:var(--t3)]">
                {rank}
              </TeamTableCell>
              <TeamTableCell compact className="font-medium">
                {row.label}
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
                  <span className="text-[12px] text-[color:var(--t3)]">—</span>
                )}
              </TeamTableCell>
            </tr>
          );
        })}
      </PeoplePagedTableShell>
    </div>
  );
}
