'use client';

import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Percent, Store, UserRound } from 'lucide-react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  formatMoneyShort,
  type RevenueFinancialsModel,
} from '@/features/owner-portfolio/revenue-financials/model';

const LINE_COLORS = [
  'var(--blue)',
  'var(--g)',
  'var(--a)',
  'var(--r)',
  '#7c8db5',
  '#5b8a72',
] as const;

export function GrossProfitPerDealTab({ model }: { model: RevenueFinancialsModel }) {
  const [drillStore, setDrillStore] = useState<string>('all');
  const flaggedStores = model.grossProfitByStore.filter((s) => s.flagged);
  const flaggedReps = useMemo(() => {
    const pool =
      drillStore === 'all'
        ? model.grossProfitReps
        : model.grossProfitReps.filter((r) => r.store === drillStore);
    return pool.filter((r) => r.flagged);
  }, [model.grossProfitReps, drillStore]);

  const repRows = useMemo(() => {
    const pool =
      drillStore === 'all'
        ? model.grossProfitReps
        : model.grossProfitReps.filter((r) => r.store === drillStore);
    return [...pool].sort(
      (a, b) => Number(b.flagged) - Number(a.flagged) || b.discountIndex - a.discountIndex,
    );
  }, [model.grossProfitReps, drillStore]);

  const paged = usePeoplePagedRows(repRows);

  const chartSeries = useMemo(() => {
    const stores =
      drillStore === 'all'
        ? model.grossProfitByStore.slice(0, 6)
        : model.grossProfitByStore.filter((s) => s.store === drillStore);
    const months = stores[0]?.series.map((p) => p.month) ?? [];
    return months.map((month, i) => {
      const point: Record<string, string | number> = { month };
      for (const s of stores) {
        point[s.store] = s.series[i]?.grossProfit ?? 0;
      }
      return point;
    });
  }, [model.grossProfitByStore, drillStore]);

  const storeKeys =
    drillStore === 'all'
      ? model.grossProfitByStore.slice(0, 6).map((s) => s.store)
      : [drillStore];

  const portfolioAvg =
    model.grossProfitByStore.length > 0
      ? Math.round(
          model.grossProfitByStore.reduce((s, r) => s + r.avgGrossProfit, 0) /
            model.grossProfitByStore.length,
        )
      : 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] text-[color:var(--t2)]">
          Gross profit per deal by store over time — declining GP often signals over-discounting to
          close (a negotiation / training gap), not a market problem.
        </p>
        <Select value={drillStore} onValueChange={setDrillStore}>
          <SelectTrigger size="sm" className="min-w-[180px]">
            <Store className="size-3.5 opacity-60" aria-hidden />
            <SelectValue placeholder="Store" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All stores (top 6)</SelectItem>
            {model.stores.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Portfolio avg GP',
            value: formatMoneyShort(portfolioAvg),
            caption: 'Per deal · recent 6 months',
            icon: Percent,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          },
          {
            title: 'Stores flagged',
            value: String(flaggedStores.length),
            caption: 'GP trend suggests discounting',
            icon: AlertTriangle,
            iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
            valueClassName: flaggedStores.length > 0 ? 'text-[color:var(--a)]' : undefined,
          },
          {
            title: 'Reps discounting',
            value: String(flaggedReps.length),
            caption: drillStore === 'all' ? 'Across portfolio' : drillStore,
            icon: UserRound,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
          },
        ]}
      />

      <PeoplePanel>
        <CardHeading
          icon={Percent}
          iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
          title="Gross profit per deal"
          subtitle={
            drillStore === 'all'
              ? 'Trend by store — select a store to isolate the line and drill into reps.'
              : `Trend for ${drillStore}`
          }
        />
        {chartSeries.length === 0 ? (
          <p className="mt-8 py-10 text-center text-[13px] text-[color:var(--t2)]">
            No gross profit trend available yet.
          </p>
        ) : (
          <div className={`mt-4 w-full ${CHART_H.lg}`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartSeries} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid {...CHART_GRID} />
                <XAxis dataKey="month" {...CHART_AXIS} />
                <YAxis {...CHART_AXIS} tickFormatter={(v) => formatMoneyShort(Number(v))} width={52} />
                <Tooltip content={<ChartTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {storeKeys.map((key, i) => {
                  const flagged = model.grossProfitByStore.find((s) => s.store === key)?.flagged;
                  return (
                    <Line
                      key={key}
                      type="monotone"
                      dataKey={key}
                      name={key.length > 18 ? `${key.slice(0, 16)}…` : key}
                      stroke={flagged ? 'var(--a)' : LINE_COLORS[i % LINE_COLORS.length]}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        {flaggedStores.length > 0 && drillStore === 'all' ? (
          <p className="mt-3 text-[12.5px] text-[color:var(--t2)]">
            Flagged for discounting pressure:{' '}
            <span className="font-medium text-[color:var(--a)]">
              {flaggedStores.map((s) => s.store).join(', ')}
            </span>
          </p>
        ) : null}
      </PeoplePanel>

      <PeoplePagedTableShell
        icon={UserRound}
        iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
        title="Rep drill-down"
        subtitle="Who is discounting heavily — negotiation skill gap, not market softness."
        columns={
          <>
            <TeamTableHeadCell>Rep</TeamTableHeadCell>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>Avg GP / deal</TeamTableHeadCell>
            <TeamTableHeadCell>Discount index</TeamTableHeadCell>
            <TeamTableHeadCell>Flag</TeamTableHeadCell>
          </>
        }
        colSpan={5}
        empty="No rep gross-profit signals in this view."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[760px]"
      >
        {paged.slice.map((row) => (
          <tr key={row.id} className={teamTableDataRowClass()}>
            <TeamTableCell compact className="font-medium">
              {row.name}
            </TeamTableCell>
            <TeamTableCell compact className="text-[color:var(--t2)]">
              {row.store}
            </TeamTableCell>
            <TeamTableCell
              compact
              className={cn(
                'tabular-nums font-medium',
                row.flagged ? 'text-[color:var(--a)]' : undefined,
              )}
            >
              {formatMoneyShort(row.avgGrossProfit)}
            </TeamTableCell>
            <TeamTableCell compact>
              <ToneChip
                tone={row.discountIndex >= 62 ? 'red' : row.discountIndex >= 45 ? 'amber' : 'green'}
              >
                {row.discountIndex}
              </ToneChip>
            </TeamTableCell>
            <TeamTableCell compact>
              {row.flagged ? (
                <ToneChip tone="amber">Over-discounting</ToneChip>
              ) : (
                <span className="text-[12px] text-[color:var(--t3)]">—</span>
              )}
            </TeamTableCell>
          </tr>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
