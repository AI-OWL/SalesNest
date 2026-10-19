'use client';

import { ArrowRight, ReceiptText } from 'lucide-react';
import { IconWell, ProgressBar, ToneChip } from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  formatDate,
  formatMinutes,
  seatTone,
  usagePct,
  type CostAnalysisModel,
} from '@/features/owner-portfolio/cost-analysis/model';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableDataRow,
  TeamTableHeadCell,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { PR } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { cn } from '@/lib/utils';
import type { CostAnalysisSelection } from '@/features/owner-portfolio/cost-analysis/CostAnalysisReportDrawer';

type AllowanceRow = {
  id: string;
  name: string;
  used: string;
  limit: string;
  remaining: string;
  pct: number | null;
  tone: 'green' | 'amber' | 'red' | 'info';
};

export function PlanUsageTab({
  model,
  onSelect,
}: {
  model: CostAnalysisModel;
  onSelect?: (s: CostAnalysisSelection) => void;
}) {
  const statusTone =
    model.subscriptionStatus === 'active'
      ? 'green'
      : model.subscriptionStatus
        ? 'amber'
        : 'neutral';

  const rows: AllowanceRow[] = [
    {
      id: 'seats',
      name: 'Seats',
      used: String(model.seats.used),
      limit: String(model.seats.limit),
      remaining: String(model.seats.remaining),
      pct: usagePct(model.seats.used, model.seats.limit),
      tone: seatTone(usagePct(model.seats.used, model.seats.limit)),
    },
    {
      id: 'minutes',
      name: 'Voice minutes',
      used: formatMinutes(model.minutes.used),
      limit: model.minutes.limit == null ? 'Not capped' : formatMinutes(model.minutes.limit),
      remaining:
        model.minutes.remaining == null ? '0' : formatMinutes(model.minutes.remaining),
      pct: usagePct(model.minutes.used, model.minutes.limit),
      tone: 'info',
    },
    {
      id: 'courses',
      name: 'Courses',
      used: String(model.courses.used),
      limit: model.courses.limit == null ? 'Not capped' : String(model.courses.limit),
      remaining: model.courses.remaining == null ? '0' : String(model.courses.remaining),
      pct: usagePct(model.courses.used, model.courses.limit),
      tone: 'info',
    },
  ];

  const paged = usePeoplePagedRows(rows, 8);

  return (
    <div className={PR.gapCards}>
      <PeoplePanel>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <IconWell icon={ReceiptText} shell={WORKSPACE_KPI_ICON_SHELL.blue} />
            <div className="min-w-0">
              <p className={cn('text-sn-xs font-medium', PR.faint)}>Current plan</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <p className={cn('text-sn-xl font-semibold tracking-[-0.03em]', PR.text)}>
                  {model.planLabel}
                </p>
                <ToneChip tone={statusTone}>{model.subscriptionStatus ?? 'None'}</ToneChip>
              </div>
              <p className={cn('mt-1 text-sn-sm', PR.dim)}>{model.periodLabel}</p>
            </div>
          </div>

          <div className="shrink-0 lg:text-right">
            <p className={cn('text-sn-xs font-medium', PR.faint)}>Monthly cost</p>
            <p className={cn('mt-1 text-sn-xl font-semibold tabular-nums tracking-[-0.03em]', PR.text)}>
              {model.assumedMonthlyCost == null
                ? 'Not configured'
                : `$${model.assumedMonthlyCost.toLocaleString()}`}
            </p>
            <a href="/billing" className={cn('mt-2 inline-flex text-sn-xs font-medium', PR.dim)}>
              Open billing
            </a>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 border-t border-[color:var(--line2)] pt-5 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className={cn('text-sn-xs', PR.faint)}>Starts</p>
            <p className={cn('mt-1 text-sn-base font-medium', PR.text)}>
              {formatDate(model.periodStart)}
            </p>
          </div>
          <ArrowRight
            className="hidden size-4 shrink-0 text-[color:var(--t3)] sm:block"
            aria-hidden
          />
          <div className="min-w-0 flex-1 sm:text-right">
            <p className={cn('text-sn-xs', PR.faint)}>Renews</p>
            <p className={cn('mt-1 text-sn-base font-medium', PR.text)}>
              {formatDate(model.periodEnd)}
            </p>
          </div>
        </div>
      </PeoplePanel>

      <PeoplePagedTableShell
        icon={ReceiptText}
        iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
        title="Allowances"
        subtitle="Click a row for allowance details"
        columns={
          <>
            <TeamTableHeadCell>Item</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[120px]">Used</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[120px]">Limit</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[120px]">Remaining</TeamTableHeadCell>
            <TeamTableHeadCell className="min-w-[180px]">Utilization</TeamTableHeadCell>
          </>
        }
        colSpan={5}
        empty="No plan allowances to show."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[640px]"
      >
        {paged.slice.map((row, i) => (
          <TeamTableDataRow
            key={row.id}
            index={i}
            className={onSelect ? 'cursor-pointer' : undefined}
            onClick={() =>
              onSelect?.({
                kind: 'allowance',
                allowanceId: row.id as 'seats' | 'minutes' | 'courses',
              })
            }
            onKeyDown={(e) => {
              if (!onSelect) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect({
                  kind: 'allowance',
                  allowanceId: row.id as 'seats' | 'minutes' | 'courses',
                });
              }
            }}
            tabIndex={onSelect ? 0 : undefined}
            role={onSelect ? 'button' : undefined}
            aria-label={onSelect ? `Open ${row.name}` : undefined}
          >
            <TeamTableCell compact>
              <p className="font-medium text-[color:var(--t1)]">{row.name}</p>
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t1)]">
              {row.used}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.limit}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.remaining}
            </TeamTableCell>
            <TeamTableCell compact>
              {row.pct == null ? (
                <span className="text-sn-sm text-[color:var(--t2)]">No cap</span>
              ) : (
                <div className="flex items-center gap-2.5">
                  <ProgressBar className="min-w-[80px]" size="xs" value={row.pct} tone={row.tone} />
                  <span className="text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
                    {row.pct}%
                  </span>
                </div>
              )}
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
