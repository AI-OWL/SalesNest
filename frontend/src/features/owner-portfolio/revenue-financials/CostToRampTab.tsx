'use client';

import { useMemo } from 'react';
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
import { GraduationCap, PiggyBank, Timer, TrendingDown } from 'lucide-react';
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
  formatMoneyShort,
  type RevenueFinancialsModel,
} from '@/features/owner-portfolio/revenue-financials/model';

export function CostToRampTab({ model }: { model: RevenueFinancialsModel }) {
  const paged = usePeoplePagedRows(model.costToRamp);
  const { currentAvg, historicalAvg, savingsPct } = model.costToRampPortfolio;

  const chartData = useMemo(
    () =>
      [...model.costToRamp]
        .sort((a, b) => b.totalCost - a.totalCost)
        .map((r) => ({
          store: r.store.length > 14 ? `${r.store.slice(0, 12)}…` : r.store,
          full: r.store,
          training: r.trainingHoursCost,
          manager: r.managerTimeCost,
          productivity: r.lostProductivityCost,
          historical: r.historicalAvg,
        })),
    [model.costToRamp],
  );

  const improving = model.costToRamp.filter((r) => r.deltaPct < 0).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Full cost to ramp a new rep — training hours, manager time, and lost productivity — compared
        to historical average. Lower cost vs history is platform ROI proof.
      </p>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Current cohort avg',
            value: formatMoneyShort(currentAvg),
            caption: 'Cost-to-ramp per new hire',
            icon: GraduationCap,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          },
          {
            title: 'Historical avg',
            value: formatMoneyShort(historicalAvg),
            caption: 'Pre / early platform baseline',
            icon: Timer,
            iconShell: WORKSPACE_KPI_ICON_SHELL.neutral,
          },
          {
            title: 'Savings vs history',
            value: savingsPct > 0 ? `−${savingsPct}%` : `${savingsPct}%`,
            caption: `${improving}/${model.costToRamp.length} stores improving`,
            icon: PiggyBank,
            iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
            valueClassName: savingsPct > 0 ? 'text-[color:var(--g)]' : 'text-[color:var(--a)]',
          },
        ]}
      />

      <PeoplePanel>
        <CardHeading
          icon={TrendingDown}
          iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
          title="Cost-to-ramp breakdown by store"
          subtitle="Stacked: training hours + manager time + lost productivity. Markers show historical avg."
        />
        {chartData.length === 0 ? (
          <p className="mt-8 py-10 text-center text-[13px] text-[color:var(--t2)]">
            No ramp-cost estimates for this portfolio yet.
          </p>
        ) : (
          <div className={`mt-4 w-full ${CHART_H.lg}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
                <CartesianGrid {...CHART_GRID} />
                <XAxis
                  dataKey="store"
                  {...CHART_AXIS}
                  interval={0}
                  angle={-28}
                  textAnchor="end"
                  height={58}
                />
                <YAxis {...CHART_AXIS} tickFormatter={(v) => formatMoneyShort(Number(v))} width={56} />
                <Tooltip content={<ChartTooltip titleKey="full" />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="training"
                  name="Training hours"
                  stackId="cost"
                  fill="var(--blue)"
                />
                <Bar
                  dataKey="manager"
                  name="Manager time"
                  stackId="cost"
                  fill="#7c6af0"
                />
                <Bar
                  dataKey="productivity"
                  name="Lost productivity"
                  stackId="cost"
                  fill="var(--a)"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="historical"
                  name="Historical avg"
                  fill="transparent"
                  stroke="var(--t3)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </PeoplePanel>

      <PeoplePagedTableShell
        icon={GraduationCap}
        iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
        title="Store cost-to-ramp detail"
        subtitle="This cohort vs historical average — negative delta is improvement."
        columns={
          <>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>Training</TeamTableHeadCell>
            <TeamTableHeadCell>Manager time</TeamTableHeadCell>
            <TeamTableHeadCell>Lost productivity</TeamTableHeadCell>
            <TeamTableHeadCell>Total</TeamTableHeadCell>
            <TeamTableHeadCell>Historical</TeamTableHeadCell>
            <TeamTableHeadCell>vs history</TeamTableHeadCell>
          </>
        }
        colSpan={7}
        empty="No cost-to-ramp rows."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[920px]"
      >
        {paged.slice.map((row) => (
          <tr key={row.store} className={teamTableDataRowClass()}>
            <TeamTableCell compact className="font-medium">
              {row.store}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {formatMoneyShort(row.trainingHoursCost)}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {formatMoneyShort(row.managerTimeCost)}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {formatMoneyShort(row.lostProductivityCost)}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums font-medium">
              {formatMoneyShort(row.totalCost)}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t3)]">
              {formatMoneyShort(row.historicalAvg)}
            </TeamTableCell>
            <TeamTableCell compact>
              <ToneChip tone={row.deltaPct < 0 ? 'green' : row.deltaPct < 5 ? 'amber' : 'red'}>
                {row.deltaPct > 0 ? '+' : ''}
                {row.deltaPct}%
              </ToneChip>
            </TeamTableCell>
          </tr>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
