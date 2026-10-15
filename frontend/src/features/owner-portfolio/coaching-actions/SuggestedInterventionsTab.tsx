'use client';

import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  CalendarPlus,
  CheckCircle2,
  Lightbulb,
  Loader2,
} from 'lucide-react';
import { CardHeading, ToneChip } from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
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
  InterventionRow,
} from '@/features/owner-portfolio/coaching-actions/model';
import type { CoachingActionSelection } from '@/features/owner-portfolio/coaching-actions/CoachingActionReportDrawer';

export function SuggestedInterventionsTab({
  model,
  onSelect,
}: {
  model: CoachingActionsModel;
  onSelect?: (s: CoachingActionSelection) => void;
}) {
  const { active } = useOwnerActiveBranch();
  const [scheduledIds, setScheduledIds] = useState<Record<string, true>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const branchRows = useMemo(
    () =>
      active ? model.interventions.filter((r) => r.store === active.name) : [],
    [model.interventions, active],
  );
  const otherRows = useMemo(
    () =>
      active ? model.interventions.filter((r) => r.store !== active.name) : [],
    [model.interventions, active],
  );

  const rows = useMemo(
    () =>
      branchRows.map((r) =>
        scheduledIds[r.id] ? { ...r, scheduled: true } : r,
      ),
    [branchRows, scheduledIds],
  );

  const scheduleMutation = useMutation({
    mutationFn: async (row: InterventionRow) => {
      const title = `Scheduled intervention: ${row.store} · ${row.category}`;
      const body = [
        row.recommendation,
        '',
        row.effortHours != null ? `Estimated effort: ${row.effortHours}h` : null,
        row.impactLabel != null
          ? `Estimated impact: ${row.impactLabel}${
              row.impactScore != null ? ` (score ${row.impactScore})` : ''
            }`
          : null,
        `Flagged: ${row.flaggedCount}${
          row.totalReps != null ? ` of ${row.totalReps} active learners` : ' learners'
        }`,
        '',
        'Queued into the Action Items / notification queue for manager confirmation.',
      ]
        .filter(Boolean)
        .join('\n');
      const res = await postOwnerAnnouncement(title, body);
      if (res.error) throw new Error(res.error);
      return row.id;
    },
    onSuccess: (id) => {
      setError(null);
      setScheduledIds((prev) => ({ ...prev, [id]: true }));
      const row = model.interventions.find((r) => r.id === id);
      setToast(
        row
          ? `Scheduled for ${row.store}: managers will get a notification prompt.`
          : 'Intervention scheduled.',
      );
    },
    onError: (err: Error) => {
      setError(err.message || 'Could not schedule intervention.');
    },
  });

  if (!active) {
    return <OwnerSelectBranchEmpty tabName="Suggested Interventions" />;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-sn-sm text-[color:var(--t2)]">
        Store recommendations from live flagged learners and curriculum bottlenecks. Effort and
        impact scores stay blank until measured.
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

      {rows.length === 0 ? (
        <PeoplePanel>
          <p className="py-10 text-center text-sn-sm text-[color:var(--t2)]">
            No store interventions to suggest right now.
          </p>
        </PeoplePanel>
      ) : (
        <div className="space-y-4">
          {rows.map((row) => {
            const scheduling =
              scheduleMutation.isPending && scheduleMutation.variables?.id === row.id;
            return (
              <PeoplePanel
                key={row.id}
                className={onSelect ? 'cursor-pointer transition-colors hover:bg-[color:var(--s2)]/40' : undefined}
                onClick={() => onSelect?.({ kind: 'intervention', row })}
                onKeyDown={(e) => {
                  if (!onSelect) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect({ kind: 'intervention', row });
                  }
                }}
                role={onSelect ? 'button' : undefined}
                tabIndex={onSelect ? 0 : undefined}
              >
                <CardHeading
                  icon={Lightbulb}
                  iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
                  title={row.store}
                  subtitle={`${row.flaggedCount}${
                    row.totalReps != null ? ` of ${row.totalReps}` : ''
                  } learners · ${row.category}`}
                  action={
                    row.impactLabel ? (
                      <ToneChip
                        tone={
                          (row.impactScore ?? 0) >= 80
                            ? 'green'
                            : (row.impactScore ?? 0) >= 60
                              ? 'amber'
                              : 'neutral'
                        }
                      >
                        {row.impactLabel}
                      </ToneChip>
                    ) : (
                      <ToneChip tone="neutral">Needs review</ToneChip>
                    )
                  }
                />
                <p className="mt-3 text-sn-sm leading-relaxed text-[color:var(--t1)]">
                  {row.recommendation}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-2.5 py-1 text-sn-xs text-[color:var(--t2)]">
                    Effort{' '}
                    <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                      {row.effortHours != null ? `${row.effortHours}h` : '0'}
                    </span>
                  </span>
                  <span className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-2.5 py-1 text-sn-xs text-[color:var(--t2)]">
                    Impact score{' '}
                    <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                      {row.impactScore ?? '0'}
                    </span>
                  </span>
                  {row.scheduled ? (
                    <span className="inline-flex items-center gap-1.5 text-sn-sm font-medium text-[color:var(--g)]">
                      <CheckCircle2 className="size-3.5" aria-hidden />
                      Scheduled
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={scheduleMutation.isPending}
                      onClick={(e) => {
                        e.stopPropagation();
                        scheduleMutation.mutate(row);
                      }}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sn-sm font-semibold text-white transition-colors',
                        'bg-[color:var(--blue)] hover:brightness-110 disabled:opacity-60',
                      )}
                    >
                      {scheduling ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : (
                        <CalendarPlus className="size-3.5" aria-hidden />
                      )}
                      Schedule
                    </button>
                  )}
                </div>
              </PeoplePanel>
            );
          })}
        </div>
      )}
      {otherRows.length > 0 ? (
        <CompareWithOtherBranches>
          <p className="text-sn-sm text-[color:var(--t2)]">
            {otherRows.length} suggestion{otherRows.length === 1 ? '' : 's'} at other rooftops
            {' · '}
            {[...new Set(otherRows.map((r) => r.store))].join(', ')}
          </p>
        </CompareWithOtherBranches>
      ) : null}
    </div>
  );
}
