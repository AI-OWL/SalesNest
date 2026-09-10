'use client';

import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  UserPlus,
  Users,
} from 'lucide-react';
import { ToneChip } from '@/components/analytics/analyticsUi';
import {
  PeopleKpiRow,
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

const URGENCY_META: Record<
  FlaggedRepUrgency,
  { label: string; tone: 'red' | 'amber' | 'neutral' }
> = {
  critical: { label: 'Critical', tone: 'red' },
  high: { label: 'High', tone: 'amber' },
  medium: { label: 'Medium', tone: 'neutral' },
};

export function FlaggedRepsTab({ model }: { model: CoachingActionsModel }) {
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

  const open = rows.filter((r) => !r.assigned);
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

  const highCount = open.filter((r) => r.urgency === 'high' || r.urgency === 'critical').length;

  const nextDue = useMemo(() => {
    const withDue = open.filter((r) => r.dueDate);
    if (withDue.length === 0) return open[0] ?? null;
    return [...withDue].sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))[0] ?? null;
  }, [open]);

  const nextDueLabel = useMemo(() => {
    if (!nextDue?.dueDate) return '—';
    const d = new Date(`${nextDue.dueDate}T12:00:00`);
    if (Number.isNaN(d.getTime())) return nextDue.dueDate;
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }, [nextDue]);

  if (!active) {
    return <OwnerSelectBranchEmpty tabName="Flagged Reps" />;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Queue of reps needing coaching intervention from live LMS signals: issue, suggested plan,
        and assign to manager.
      </p>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Open in queue',
            value: String(open.length),
            caption: `${rows.length - open.length} assigned`,
            icon: Users,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          },
          {
            title: 'High urgency',
            value: String(highCount),
            caption: 'From high risk LMS signals',
            icon: AlertTriangle,
            iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
            valueClassName: highCount > 0 ? 'text-[color:var(--r)]' : undefined,
          },
          {
            title: 'Next due date',
            value: nextDueLabel,
            caption: nextDue?.dueDate
              ? `For ${nextDue.name} · ${nextDue.store}`
              : nextDue
                ? 'No due dates on file yet'
                : 'Queue is clear',
            icon: CalendarClock,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
            valueClassName: 'text-[clamp(1.35rem,2.8vw,1.85rem)] tracking-[-0.03em]',
          },
        ]}
      />

      {error ? (
        <p className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--r)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s2))] px-4 py-3 text-[13px] text-[color:var(--r)]">
          {error}
        </p>
      ) : null}
      {toast ? (
        <p className="flex items-start gap-2 rounded-[10px] border border-[color:color-mix(in_oklab,var(--g)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--g)_8%,var(--s2))] px-4 py-3 text-[13px] text-[color:var(--t1)]">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[color:var(--g)]" aria-hidden />
          {toast}
        </p>
      ) : null}

      <PeoplePagedTableShell
        icon={AlertTriangle}
        iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
        title="Flagged reps queue"
        subtitle="LMS signal issues · coaching plan · assign to manager."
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
        minWidthClass="min-w-[1100px]"
      >
        {paged.slice.map((row, i) => {
          const meta = URGENCY_META[row.urgency];
          const assigning =
            assignMutation.isPending && assignMutation.variables?.id === row.id;
          return (
            <TeamTableDataRow key={row.id} index={i}>
              <TeamTableCell compact className="font-medium">
                {row.name}
              </TeamTableCell>
              <TeamTableCell compact className="text-[color:var(--t2)]">
                {row.store}
              </TeamTableCell>
              <TeamTableCell compact className="max-w-[220px] text-[color:var(--t1)]">
                {row.issue}
              </TeamTableCell>
              <TeamTableCell compact className="max-w-[280px] text-[12.5px] text-[color:var(--t2)]">
                {row.coachingPlan ?? '—'}
              </TeamTableCell>
              <TeamTableCell compact>
                <ToneChip tone={meta.tone}>{meta.label}</ToneChip>
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {row.dueDate ?? '—'}
              </TeamTableCell>
              <TeamTableCell compact>
                {row.assigned ? (
                  <span
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5',
                      'bg-[color:color-mix(in_oklab,var(--g)_12%,transparent)]',
                      'text-[12px] font-semibold text-[color:var(--g)]',
                    )}
                  >
                    <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                    Assigned
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={assignMutation.isPending}
                    onClick={() => assignMutation.mutate(row)}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3',
                      'bg-[color:var(--blue)] text-[12.5px] font-semibold text-white',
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
          <p className="text-[13px] text-[color:var(--t2)]">
            {otherRows.length} flagged rep{otherRows.length === 1 ? '' : 's'} at other rooftops
            {' · '}
            {[...new Set(otherRows.map((r) => r.store))].join(', ')}
          </p>
        </CompareWithOtherBranches>
      ) : null}
    </div>
  );
}
