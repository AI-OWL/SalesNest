'use client';

import { GraduationCap, PiggyBank, Timer } from 'lucide-react';
import { ToneChip } from '@/components/analytics/analyticsUi';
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
  const improving = model.costToRamp.filter((r) => r.deltaPct < 0).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Full cost to ramp a new rep: training hours, manager time, and lost productivity: compared
        to historical average. Lower cost vs history is platform ROI proof.
      </p>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Current cohort avg',
            value: formatMoneyShort(currentAvg),
            caption: 'Cost to ramp per new hire',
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

      <PeoplePagedTableShell
        icon={GraduationCap}
        iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
        title="Cost to ramp by store"
        subtitle="This cohort vs historical average: negative delta is improvement."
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
        empty="No cost to ramp rows."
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
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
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
