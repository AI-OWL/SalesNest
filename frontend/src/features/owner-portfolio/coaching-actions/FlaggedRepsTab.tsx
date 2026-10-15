'use client';

import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  UserPlus,
} from 'lucide-react';
import { ToneChip } from '@/components/analytics/analyticsUi';
import {
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { postOwnerAnnouncement } from '@/features/owner-portfolio/api';
import {
  CompareWithOtherBranches,
  OwnerSelectBranchEmpty,
  useOwnerActiveBranch,
} from '@/features/owner-portfolio/branch';
import { cn } from '@/lib/utils';
import type {
  CoachingActionsModel,
  FlaggedRepRow,
  FlaggedRepUrgency,
} from '@/features/owner-portfolio/coaching-actions/model';
import type { CoachingActionSelection } from '@/features/owner-portfolio/coaching-actions/CoachingActionReportDrawer';

const URGENCY_META: Record<
  FlaggedRepUrgency,
  { label: string; tone: 'red' | 'amber' | 'neutral' }
> = {
  critical: { label: 'Critical', tone: 'red' },
  high: { label: 'High', tone: 'amber' },
  medium: { label: 'Medium', tone: 'neutral' },
};

export function FlaggedRepsTab({
  model,
  onSelect,
}: {
  model: CoachingActionsModel;
  onSelect?: (s: CoachingActionSelection) => void;
}) {
  const { active } = useOwnerActiveBranch();
  const [assignedIds, setAssignedIds] = useState<Record<string, true>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const branchRows = useMemo(
    () =>
      active
        ? model.flaggedReps.filter((r) => r.store === active.name)
        : [],
    [model.flaggedReps, active],
  );
  const otherRows = useMemo(
    () =>
      active
        ? model.flaggedReps.filter((r) => r.store !== active.name)
        : model.flaggedReps,
    [model.flaggedReps, active],
  );

  const rows = useMemo(
    () =>
      branchRows.map((r) =>
        assignedIds[r.id] ? { ...r, assigned: true } : r,
      ),
    [branchRows, assignedIds],
  );

  const paged = usePeoplePagedRows(rows, 8);

  const assignMutation = useMutation({
    mutationFn: async (row: FlaggedRepRow) => {
      const title = `Coaching assignment: ${row.name} @ ${row.store}`;
      const body = [
        `Assign to: ${row.suggestedManager ?? 'Store manager'}`,
        row.dueDate ? `Due: ${row.dueDate}` : null,
        `Urgency: ${row.urgency}`,
        row.impactScore != null ? `Impact score: ${row.impactScore}` : null,
        `Issue: ${row.issue}`,
        '',
        'Suggested coaching plan:',
        row.coachingPlan ?? 'Follow up on the flagged LMS signals.',
      ]
        .filter(Boolean)
        .join('\n');
      const res = await postOwnerAnnouncement(title, body);
      if (res.error) throw new Error(res.error);
      return row.id;
    },
    onSuccess: (id) => {
      setError(null);
      setAssignedIds((prev) => ({ ...prev, [id]: true }));
      const row = model.flaggedReps.find((r) => r.id === id);
      setToast(
        row
          ? `Assigned ${row.name} to ${row.suggestedManager ?? 'manager'}${
              row.dueDate ? ` · due ${row.dueDate}` : ''
            }`
          : 'Coaching assigned to manager.',
      );
    },
    onError: (err: Error) => {
      setError(err.message || 'Could not assign coaching.');
    },
  });

  if (!active) {
    return <OwnerSelectBranchEmpty tabName="Flagged Reps" />;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-sn-sm text-[color:var(--t2)]">
        Queue of reps needing coaching intervention from live LMS signals: issue, suggested plan,
        and assign to manager.
      </p>

      {error ? (
        <p className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--r)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s2))] px-4 py-3 text-sn-sm text-[color:var(--r)]">
          {error}
        </p>
      ) : null}
      {toast ? (
        <p className="flex items-start gap-2 rounded-[10px] border border-[color:color-mix(in_oklab,var(--g)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--g)_8%,var(--s2))] px-4 py-3 text-sn-sm text-[color:var(--t1)]">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[color:var(--g)]" aria-hidden />
          {toast}
        </p>
      ) : null}

      <PeoplePagedTableShell
        icon={AlertTriangle}
        iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
        title="Flagged reps queue"
        subtitle="Click a row for details · assign from the action column."
        columns={
          <>
            <TeamTableHeadCell>Rep</TeamTableHeadCell>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>Issue</TeamTableHeadCell>
            <TeamTableHeadCell>Suggested plan</TeamTableHeadCell>
            <TeamTableHeadCell>Urgency</TeamTableHeadCell>
            <TeamTableHeadCell>Due</TeamTableHeadCell>
            <TeamTableHeadCell>Action</TeamTableHeadCell>
          </>
        }
        colSpan={7}
        empty="No flagged LMS signals in this portfolio yet."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[1100px]"
      >
        {paged.slice.map((row, i) => {
          const meta = URGENCY_META[row.urgency];
          const assigning =
            assignMutation.isPending && assignMutation.variables?.id === row.id;
          return (
            <TeamTableDataRow
              key={row.id}
              index={i}
              className={onSelect ? 'cursor-pointer' : undefined}
              onClick={() => onSelect?.({ kind: 'flagged', row })}
              onKeyDown={(e) => {
                if (!onSelect) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect({ kind: 'flagged', row });
                }
              }}
              tabIndex={onSelect ? 0 : undefined}
              role={onSelect ? 'button' : undefined}
              aria-label={onSelect ? `Open ${row.name}` : undefined}
            >
              <TeamTableCell compact className="font-medium">
                {row.name}
              </TeamTableCell>
              <TeamTableCell compact className="text-[color:var(--t2)]">
                {row.store}
              </TeamTableCell>
              <TeamTableCell compact className="max-w-[220px] text-[color:var(--t1)]">
                {row.issue}
              </TeamTableCell>
              <TeamTableCell compact className="max-w-[280px] text-sn-sm text-[color:var(--t2)]">
                {row.coachingPlan ?? '0'}
              </TeamTableCell>
              <TeamTableCell compact>
                <ToneChip tone={meta.tone}>{meta.label}</ToneChip>
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {row.dueDate ?? '0'}
              </TeamTableCell>
              <TeamTableCell compact>
                {row.assigned ? (
                  <span
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5',
                      'bg-[color:color-mix(in_oklab,var(--g)_12%,transparent)]',
                      'text-sn-xs font-semibold text-[color:var(--g)]',
                    )}
                  >
                    <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                    Assigned
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={assignMutation.isPending}
                    onClick={(e) => {
                      e.stopPropagation();
                      assignMutation.mutate(row);
                    }}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3',
                      'bg-[color:var(--blue)] text-sn-sm font-semibold text-white',
                      'shadow-[0_1px_2px_rgba(15,23,42,0.12)]',
                      'transition-[filter,transform,box-shadow] duration-150',
                      'hover:brightness-110 hover:shadow-[0_2px_8px_color-mix(in_oklab,var(--blue)_35%,transparent)]',
                      'active:translate-y-px',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s3)]',
                      'disabled:pointer-events-none disabled:opacity-55',
                    )}
                    title={`Assign ${row.name} to ${row.suggestedManager ?? 'store manager'}`}
                  >
                    {assigning ? (
                      <Loader2 className="size-3.5 shrink-0 animate-spin opacity-90" aria-hidden />
                    ) : (
                      <UserPlus className="size-3.5 shrink-0 opacity-95" aria-hidden />
                    )}
                    Assign to manager
                  </button>
                )}
              </TeamTableCell>
            </TeamTableDataRow>
          );
        })}
      </PeoplePagedTableShell>
      {otherRows.length > 0 ? (
        <CompareWithOtherBranches>
          <p className="text-sn-sm text-[color:var(--t2)]">
            {otherRows.length} flagged rep{otherRows.length === 1 ? '' : 's'} at other rooftops
            {' · '}
            {[...new Set(otherRows.map((r) => r.store))].join(', ')}
          </p>
        </CompareWithOtherBranches>
      ) : null}
    </div>
  );
}
