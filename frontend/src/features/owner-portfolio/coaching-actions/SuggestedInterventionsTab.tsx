'use client';

import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  CalendarPlus,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Sparkles,
  Target,
} from 'lucide-react';
import { CardHeading, ToneChip } from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { postOwnerAnnouncement } from '@/features/owner-portfolio/api';
import { cn } from '@/lib/utils';
import type {
  CoachingActionsModel,
  InterventionRow,
} from '@/features/owner-portfolio/coaching-actions/model';

export function SuggestedInterventionsTab({ model }: { model: CoachingActionsModel }) {
  const [scheduledIds, setScheduledIds] = useState<Record<string, true>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      model.interventions.map((r) =>
        scheduledIds[r.id] ? { ...r, scheduled: true } : r,
      ),
    [model.interventions, scheduledIds],
  );

  const open = rows.filter((r) => !r.scheduled);

  const scheduleMutation = useMutation({
    mutationFn: async (row: InterventionRow) => {
      const title = `Scheduled intervention: ${row.store} · ${row.category}`;
      const body = [
        row.recommendation,
        '',
        `Estimated effort: ${row.effortHours}h`,
        `Estimated impact: ${row.impactLabel} (score ${row.impactScore})`,
        `Flagged: ${row.flaggedCount} of ${row.totalReps} reps`,
        '',
        'Queued into calendar / notification system for manager confirmation.',
      ].join('\n');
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
          ? `Scheduled for ${row.store} — managers will get a calendar/notification prompt.`
          : 'Intervention scheduled.',
      );
    },
    onError: (err: Error) => {
      setError(err.message || 'Could not schedule intervention.');
    },
  });

  const avgEffort =
    open.length > 0
      ? Math.round((open.reduce((s, r) => s + r.effortHours, 0) / open.length) * 10) / 10
      : 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Agent-generated, store-specific recommendations — estimated effort and impact, with one-click
        Schedule into the notification / calendar queue.
      </p>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Open suggestions',
            value: String(open.length),
            caption: `${rows.length - open.length} scheduled`,
            icon: Lightbulb,
            iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
          },
          {
            title: 'Avg effort',
            value: avgEffort ? `${avgEffort}h` : '—',
            caption: 'Per suggested session',
            icon: Target,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          },
          {
            title: 'Top impact',
            value: open[0] ? String(open[0].impactScore) : '—',
            caption: open[0]?.store ?? 'Queue clear',
            icon: Sparkles,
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

      {rows.length === 0 ? (
        <PeoplePanel>
          <p className="py-10 text-center text-[13px] text-[color:var(--t2)]">
            No store interventions to suggest right now.
          </p>
        </PeoplePanel>
      ) : (
        <div className="space-y-4">
          {rows.map((row) => {
            const scheduling =
              scheduleMutation.isPending && scheduleMutation.variables?.id === row.id;
            return (
              <PeoplePanel key={row.id}>
                <CardHeading
                  icon={Lightbulb}
                  iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
                  title={row.store}
                  subtitle={`${row.flaggedCount} of ${row.totalReps} reps · ${row.category}`}
                  action={
                    <ToneChip
                      tone={
                        row.impactScore >= 80
                          ? 'green'
                          : row.impactScore >= 60
                            ? 'amber'
                            : 'neutral'
                      }
                    >
                      {row.impactLabel}
                    </ToneChip>
                  }
                />
                <p className="mt-3 text-[13.5px] leading-relaxed text-[color:var(--t1)]">
                  {row.recommendation}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-2.5 py-1 text-[12px] text-[color:var(--t2)]">
                    Effort{' '}
                    <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                      {row.effortHours}h
                    </span>
                  </span>
                  <span className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-2.5 py-1 text-[12px] text-[color:var(--t2)]">
                    Impact score{' '}
                    <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                      {row.impactScore}
                    </span>
                  </span>
                  {row.scheduled ? (
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[color:var(--g)]">
                      <CheckCircle2 className="size-3.5" aria-hidden />
                      Scheduled
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={scheduleMutation.isPending}
                      onClick={() => scheduleMutation.mutate(row)}
                      className={cn(
                        'inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-[13px] font-semibold text-white transition-colors',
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
    </div>
  );
}
