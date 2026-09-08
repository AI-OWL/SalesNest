'use client';

import { AlertOctagon, Clock3, ShieldAlert, Wallet } from 'lucide-react';
import { CardHeading, ToneChip } from '@/components/analytics/analyticsUi';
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

export function RevenueAtRiskTab({ model }: { model: RevenueFinancialsModel }) {
  const paged = usePeoplePagedRows(model.revenueAtRisk);
  const totalPipeline = model.revenueAtRisk.reduce((s, r) => s + r.pipelineValueExposed, 0);
  const totalNet = model.revenueAtRisk.reduce((s, r) => s + r.netRevenueRisk, 0);
  const totalReps = model.revenueAtRisk.reduce((s, r) => s + r.atRiskReps.length, 0);
  const top = model.revenueAtRisk[0];

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Pipeline exposure if flagged reps leave — money language for turnover risk that owners can
        take to the board.
      </p>

      <PeopleKpiRow
        metrics={[
          {
            title: 'At-risk reps',
            value: String(totalReps),
            caption: `Across ${model.revenueAtRisk.length} stores`,
            icon: ShieldAlert,
            iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
          },
          {
            title: 'Pipeline exposed',
            value: formatMoneyShort(totalPipeline),
            caption: 'If flagged reps exit',
            icon: Wallet,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
            valueClassName: totalPipeline > 0 ? 'text-[color:var(--a)]' : undefined,
          },
          {
            title: 'Net revenue risk',
            value: formatMoneyShort(totalNet),
            caption: 'Pipeline + backfill drag',
            icon: AlertOctagon,
            iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
            valueClassName: totalNet > 0 ? 'text-[color:var(--r)]' : undefined,
          },
        ]}
      />

      {top ? (
        <PeoplePanel>
          <CardHeading
            icon={AlertOctagon}
            iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
            title="Headline exposure"
            subtitle="Plain-language calculation for the highest-risk store."
          />
          <blockquote className="mt-4 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-4 py-4 sm:px-5">
            <p className="text-[15px] leading-relaxed text-[color:var(--t1)]">
              If your{' '}
              <span className="font-semibold tabular-nums">{top.atRiskReps.length}</span> flagged
              reps at <span className="font-semibold">{top.store}</span> leave, here&apos;s the
              pipeline exposure:{' '}
              <span className="font-semibold tabular-nums text-[color:var(--r)]">
                {formatMoneyShort(top.pipelineValueExposed)}
              </span>
              . With ~{top.backfillDaysEstimate} days to backfill, net revenue risk is{' '}
              <span className="font-semibold tabular-nums text-[color:var(--r)]">
                {formatMoneyShort(top.netRevenueRisk)}
              </span>
              .
            </p>
            <p className="mt-2 text-[12px] text-[color:var(--t3)]">
              At risk: {top.atRiskReps.join(', ')}
            </p>
          </blockquote>
        </PeoplePanel>
      ) : null}

      <PeoplePagedTableShell
        icon={Clock3}
        iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
        title="Revenue-at-risk by store"
        subtitle="Store, at-risk reps, pipeline exposed, backfill time, net revenue risk."
        columns={
          <>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>At-risk rep(s)</TeamTableHeadCell>
            <TeamTableHeadCell>Pipeline value exposed</TeamTableHeadCell>
            <TeamTableHeadCell>Backfill time</TeamTableHeadCell>
            <TeamTableHeadCell>Net revenue risk</TeamTableHeadCell>
          </>
        }
        colSpan={5}
        empty="No flagged attrition exposure in the current snapshot."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[860px]"
      >
        {paged.slice.map((row) => (
          <tr key={row.id} className={teamTableDataRowClass()}>
            <TeamTableCell compact className="font-medium">
              {row.store}
            </TeamTableCell>
            <TeamTableCell compact>
              <div className="flex flex-wrap gap-1">
                {row.atRiskReps.map((name) => (
                  <ToneChip key={name} tone="amber">
                    {name}
                  </ToneChip>
                ))}
              </div>
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums font-medium text-[color:var(--a)]">
              {formatMoneyShort(row.pipelineValueExposed)}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              ~{row.backfillDaysEstimate}d
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums font-semibold text-[color:var(--r)]">
              {formatMoneyShort(row.netRevenueRisk)}
            </TeamTableCell>
          </tr>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
