'use client';

import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  BookOpen,
  ClipboardList,
  Lightbulb,
  Loader2,
  Send,
} from 'lucide-react';
import { CardHeading, ToneChip } from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { postOwnerAnnouncement } from '@/features/owner-portfolio/api';
import { cn } from '@/lib/utils';
import type {
  BenchmarkingModel,
  PlaybookRow,
} from '@/features/owner-portfolio/benchmarking/model';

type QueuedMeta = {
  pushedAt: string;
  pushedToCount: number;
};

export function BestPracticePlaybooksTab({ model }: { model: BenchmarkingModel }) {
  const [queued, setQueued] = useState<Record<string, QueuedMeta>>({});
  const [pushError, setPushError] = useState<string | null>(null);
  const [lastQueuedId, setLastQueuedId] = useState<string | null>(null);

  const playbooks = useMemo<PlaybookRow[]>(
    () =>
      model.playbooks.map((p) => {
        const meta = queued[p.id];
        if (!meta || p.status !== 'suggested') return p;
        return {
          ...p,
          status: 'queued' as const,
          pushedAt: meta.pushedAt,
          pushedToCount: meta.pushedToCount,
          adoptedCount: 0,
          resultingImprovement: null,
        };
      }),
    [model.playbooks, queued],
  );

  const liveSuggestions = useMemo(
    () => playbooks.filter((p) => p.status === 'suggested'),
    [playbooks],
  );

  const library = useMemo(() => {
    const rows = playbooks.filter(
      (p) => p.status === 'queued' || p.status === 'adopted' || p.status === 'measured',
    );
    // Most recent first
    return [...rows].sort((a, b) => (b.pushedAt ?? '').localeCompare(a.pushedAt ?? ''));
  }, [playbooks]);

  const paged = usePeoplePagedRows(library);

  const pushMutation = useMutation({
    mutationFn: async (playbook: PlaybookRow) => {
      const title = `Action item: Push DNA playbook: ${playbook.strengthMetric}`;
      const body = [
        `Source store: ${playbook.sourceStore}`,
        `Headline: ${playbook.headline}`,
        `Detail: ${playbook.detail}`,
        `Category: ${playbook.category}`,
        `DNA module: ${playbook.dnaModule}`,
        `Setup: ${playbook.trainingSetup}`,
        `Target stores: ${playbook.targetStores.join(', ') || 'Underperforming rooftops'}`,
        '',
        'Queued for Agent Briefing approval: review before applying DNA configuration to target stores.',
      ].join('\n');
      const res = await postOwnerAnnouncement(title, body);
      if (res.error) throw new Error(res.error);
      return {
        id: playbook.id,
        pushedToCount: playbook.targetStores.length,
      };
    },
    onSuccess: ({ id, pushedToCount }) => {
      setPushError(null);
      setLastQueuedId(id);
      setQueued((prev) => ({
        ...prev,
        [id]: {
          pushedAt: new Date().toISOString().slice(0, 10),
          pushedToCount,
        },
      }));
    },
    onError: (err: Error) => {
      setPushError(err.message || 'Could not queue playbook for approval.');
    },
  });

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Auto-surfaced winning setups from your strongest stores: push DNA/training configs into the
        Action Items queue for approval, then track adoption and measured lift.
      </p>

      {pushError ? (
        <p className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--r)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s2))] px-4 py-3 text-[13px] text-[color:var(--r)]">
          {pushError}
        </p>
      ) : null}
      {lastQueuedId ? (
        <p className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--g)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--g)_8%,var(--s2))] px-4 py-3 text-[13px] text-[color:var(--t1)]">
          Playbook queued for Agent Briefing approval. Managers will see it as an action item before
          DNA is applied to target stores.
        </p>
      ) : null}

      <section className="space-y-4" aria-label="Auto-surfaced recommendations">
        <div className="flex items-center gap-2">
          <Lightbulb className="size-4 text-[color:var(--a)]" aria-hidden />
          <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">
            Recommendations
          </h2>
        </div>

        {liveSuggestions.length === 0 ? (
          <PeoplePanel>
            <PeopleEmptyState
              icon={Lightbulb}
              title="No outperformance patterns detected this period"
              detail="When a store’s readiness clearly beats the group average, a playbook card will surface here."
            />
          </PeoplePanel>
        ) : (
          liveSuggestions.map((playbook) => (
            <PeoplePanel key={playbook.id}>
              <CardHeading
                icon={BookOpen}
                iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
                title={playbook.headline}
                subtitle={playbook.detail}
              />
              <div className="mt-3 flex flex-wrap gap-1.5">
                <ToneChip tone="neutral">{playbook.category}</ToneChip>
                <ToneChip tone="neutral">{playbook.dnaModule}</ToneChip>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={pushMutation.isPending}
                  onClick={() => pushMutation.mutate(playbook)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-[13px] font-semibold text-white transition-colors',
                    'bg-[color:var(--blue)] hover:brightness-110 disabled:opacity-60',
                  )}
                >
                  {pushMutation.isPending && pushMutation.variables?.id === playbook.id ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Send className="size-3.5" aria-hidden />
                  )}
                  Push to underperforming stores
                </button>
                <p className="text-[12px] text-[color:var(--t2)]">
                  Queues an Action Item for approval: does not apply DNA until approved.
                </p>
              </div>
            </PeoplePanel>
          ))
        )}
      </section>

      <PeoplePagedTableShell
        icon={ClipboardList}
        iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
        title="Playbook library"
        subtitle="Past pushes · adoption · measured improvement only: never estimates."
        columns={
          <>
            <TeamTableHeadCell>Playbook</TeamTableHeadCell>
            <TeamTableHeadCell>Pushed to</TeamTableHeadCell>
            <TeamTableHeadCell>Date</TeamTableHeadCell>
            <TeamTableHeadCell>Adoption</TeamTableHeadCell>
            <TeamTableHeadCell>Resulting improvement</TeamTableHeadCell>
          </>
        }
        colSpan={5}
        empty="No playbooks pushed yet."
        emptyContent={
          <PeopleEmptyState
            icon={ClipboardList}
            title="No playbooks in the library yet"
            detail="Push a recommendation above to start the closed-loop record. Results stay blank until measured."
          />
        }
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[780px]"
      >
        {paged.slice.map((row, i) => {
          const pushed = row.pushedToCount ?? row.targetStores.length;
          const adopted = row.adoptedCount;
          return (
            <TeamTableDataRow key={row.id} index={i}>
              <TeamTableCell compact className="max-w-[280px] font-medium">
                {row.strengthMetric}
                <span className="mt-0.5 block text-[11.5px] font-normal text-[color:var(--t2)]">
                  from {row.sourceStore}
                </span>
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {pushed} {pushed === 1 ? 'store' : 'stores'}
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {row.pushedAt ?? '0'}
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {adopted == null ? '0' : `${adopted} of ${pushed} stores adopted`}
              </TeamTableCell>
              <TeamTableCell compact>
                {row.resultingImprovement ? (
                  <span className="text-[color:var(--t1)]">{row.resultingImprovement}</span>
                ) : (
                  <span className="text-[color:var(--t2)]">Too early to tell</span>
                )}
              </TeamTableCell>
            </TeamTableDataRow>
          );
        })}
      </PeoplePagedTableShell>
    </div>
  );
}
