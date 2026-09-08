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
  teamTableDataRowClass,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { postOwnerAnnouncement } from '@/features/owner-portfolio/api';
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
  const [assignedIds, setAssignedIds] = useState<Record<string, true>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      model.flaggedReps.map((r) =>
        assignedIds[r.id] ? { ...r, assigned: true } : r,
      ),
    [model.flaggedReps, assignedIds],
  );

  const open = rows.filter((r) => !r.assigned);
  const paged = usePeoplePagedRows(rows, 8);

  const assignMutation = useMutation({
    mutationFn: async (row: FlaggedRepRow) => {
      const title = `Coaching assignment: ${row.name} @ ${row.store}`;
      const body = [
        `Assign to: ${row.suggestedManager}`,
        `Due: ${row.dueDate}`,
        `Urgency: ${row.urgency} · impact ${row.impactScore}`,
        `Issue: ${row.issue}`,
        '',
        `Suggested coaching plan:`,
        row.coachingPlan,
      ].join('\n');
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
          ? `Assigned ${row.name} to ${row.suggestedManager} · due ${row.dueDate}`
          : 'Coaching assigned to manager.',
      );
    },
    onError: (err: Error) => {
      setError(err.message || 'Could not assign coaching.');
    },
  });

  const critical = open.filter((r) => r.urgency === 'critical').length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Queue of reps needing coaching intervention — ranked by urgency and impact, with a specific
        issue, suggested plan, and one-click assign to manager.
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
            title: 'Critical',
            value: String(critical),
            caption: 'Need action within ~48h',
            icon: AlertTriangle,
            iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
            valueClassName: critical > 0 ? 'text-[color:var(--r)]' : undefined,
          },
          {
            title: 'Next due',
            value: open[0]?.dueDate ?? '—',
            caption: open[0] ? open[0].name : 'Queue clear',
            icon: CalendarClock,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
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
        subtitle="Specific issues · coaching scripts · assign + due date."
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
        empty="No flagged reps in the current portfolio snapshot."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[1100px]"
      >
        {paged.slice.map((row) => {
          const meta = URGENCY_META[row.urgency];
          const assigning =
            assignMutation.isPending && assignMutation.variables?.id === row.id;
          return (
            <tr key={row.id} className={teamTableDataRowClass()}>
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
                {row.coachingPlan}
              </TeamTableCell>
              <TeamTableCell compact>
                <ToneChip tone={meta.tone}>{meta.label}</ToneChip>
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {row.dueDate}
              </TeamTableCell>
              <TeamTableCell compact>
                {row.assigned ? (
                  <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[color:var(--g)]">
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    Assigned
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={assignMutation.isPending}
                    onClick={() => assignMutation.mutate(row)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-1.5 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s2)] disabled:opacity-60',
                    )}
                    title={`Assign to ${row.suggestedManager}`}
                  >
                    {assigning ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    ) : (
                      <UserPlus className="size-3.5" aria-hidden />
                    )}
                    Assign to manager
                  </button>
                )}
              </TeamTableCell>
            </tr>
          );
        })}
      </PeoplePagedTableShell>
    </div>
  );
}
