'use client';

import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Lightbulb,
  Loader2,
  Send,
  Sparkles,
} from 'lucide-react';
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
import { postOwnerAnnouncement } from '@/features/owner-portfolio/api';
import { cn } from '@/lib/utils';
import type {
  BenchmarkingModel,
  PlaybookRow,
  PlaybookStatus,
} from '@/features/owner-portfolio/benchmarking/model';

const STATUS_META: Record<
  PlaybookStatus,
  { label: string; tone: 'green' | 'amber' | 'neutral' | 'red' }
> = {
  suggested: { label: 'Suggested', tone: 'amber' },
  queued: { label: 'Queued for approval', tone: 'neutral' },
  adopted: { label: 'Adopted', tone: 'green' },
  measured: { label: 'Measured lift', tone: 'green' },
};

export function BestPracticePlaybooksTab({ model }: { model: BenchmarkingModel }) {
  const [queuedIds, setQueuedIds] = useState<Record<string, string>>({});
  const [pushError, setPushError] = useState<string | null>(null);
  const [lastQueuedId, setLastQueuedId] = useState<string | null>(null);

  const playbooks = useMemo<PlaybookRow[]>(
    () =>
      model.playbooks.map((p) => {
        const pushedAt = queuedIds[p.id];
        if (!pushedAt || p.status !== 'suggested') return p;
        return {
          ...p,
          status: 'queued' as const,
          pushedAt,
          adoptionRate: p.adoptionRate ?? 0,
        };
      }),
    [model.playbooks, queuedIds],
  );

  const liveSuggestions = useMemo(
    () => playbooks.filter((p) => p.status === 'suggested'),
    [playbooks],
  );
  const library = useMemo(
    () =>
      playbooks.filter(
        (p) => p.status === 'queued' || p.status === 'adopted' || p.status === 'measured',
      ),
    [playbooks],
  );

  const paged = usePeoplePagedRows(library, 8);

  const pushMutation = useMutation({
    mutationFn: async (playbook: PlaybookRow) => {
      const title = `Action item: Push DNA playbook — ${playbook.strengthMetric}`;
      const body = [
        `Source store: ${playbook.sourceStore}`,
        `Insight: ${playbook.insight}`,
        `DNA / training focus: ${playbook.dnaFocus.join(' · ')}`,
        `Setup: ${playbook.trainingSetup}`,
        `Target stores: ${playbook.targetStores.join(', ') || 'Underperforming rooftops'}`,
        '',
        'Queued for Agent Briefing approval — review before applying DNA configuration to target stores.',
      ].join('\n');
      const res = await postOwnerAnnouncement(title, body);
      if (res.error) throw new Error(res.error);
      return playbook.id;
    },
    onSuccess: (id) => {
      setPushError(null);
      setLastQueuedId(id);
      setQueuedIds((prev) => ({
        ...prev,
        [id]: new Date().toISOString().slice(0, 10),
      }));
    },
    onError: (err: Error) => {
      setPushError(err.message || 'Could not queue playbook for approval.');
    },
  });

  const measured = playbooks.filter((p) => p.status === 'measured').length;
  const avgAdoption =
    library.filter((p) => p.adoptionRate != null).length > 0
      ? Math.round(
          library
            .filter((p) => p.adoptionRate != null)
            .reduce((s, p) => s + (p.adoptionRate ?? 0), 0) /
            library.filter((p) => p.adoptionRate != null).length,
        )
      : null;

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Auto-surfaced winning setups from your strongest stores — push DNA/training configs to
        underperformers into the Action Items queue for approval, then track adoption and lift.
      </p>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Live suggestions',
            value: String(liveSuggestions.length),
            caption: 'Ready to review & push',
            icon: Lightbulb,
            iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
          },
          {
            title: 'Avg adoption',
            value: avgAdoption != null ? `${avgAdoption}%` : '—',
            caption: 'Past playbooks pushed',
            icon: CheckCircle2,
            iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
          },
          {
            title: 'Measured wins',
            value: String(measured),
            caption: 'Closed-loop improvement proven',
            icon: Sparkles,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
          },
        ]}
      />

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

      <div className="space-y-4">
        {liveSuggestions.length === 0 ? (
          <PeoplePanel>
            <p className="py-8 text-center text-[13px] text-[color:var(--t2)]">
              No new playbooks to surface — check the library for previously pushed configs.
            </p>
          </PeoplePanel>
        ) : (
          liveSuggestions.map((playbook) => (
            <PeoplePanel key={playbook.id}>
              <CardHeading
                icon={BookOpen}
                iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
                title={playbook.title}
                subtitle={`From ${playbook.sourceStore} · +${playbook.strengthLiftPct}% vs group`}
                action={<ToneChip tone="amber">Auto-surfaced</ToneChip>}
              />
              <p className="mt-3 text-[13.5px] leading-relaxed text-[color:var(--t1)]">
                {playbook.insight}
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-3.5 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                    DNA / training setup
                  </p>
                  <ul className="mt-2 space-y-1.5 text-[12.5px] text-[color:var(--t2)]">
                    {playbook.dnaFocus.map((f) => (
                      <li key={f} className="flex gap-1.5">
                        <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[color:var(--blue)]" />
                        {f}
                      </li>
                    ))}
                    <li className="flex gap-1.5">
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[color:var(--g)]" />
                      {playbook.trainingSetup}
                    </li>
                  </ul>
                </div>
                <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-3.5 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                    Push targets
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {playbook.targetStores.map((s) => (
                      <ToneChip key={s} tone="neutral">
                        {s}
                      </ToneChip>
                    ))}
                  </div>
                  <p className="mt-3 text-[12px] text-[color:var(--t3)]">
                    One-click queues an Action Item for approval — does not apply DNA until approved.
                  </p>
                </div>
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
                  Push this DNA configuration to underperforming stores
                </button>
              </div>
            </PeoplePanel>
          ))
        )}
      </div>

      <PeoplePagedTableShell
        icon={ClipboardList}
        iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
        title="Playbook library"
        subtitle="Past pushes · adoption rate · resulting improvement — closes the loop."
        columns={
          <>
            <TeamTableHeadCell>Playbook</TeamTableHeadCell>
            <TeamTableHeadCell>Source</TeamTableHeadCell>
            <TeamTableHeadCell>Pushed</TeamTableHeadCell>
            <TeamTableHeadCell>Status</TeamTableHeadCell>
            <TeamTableHeadCell>Adoption</TeamTableHeadCell>
            <TeamTableHeadCell>Result</TeamTableHeadCell>
          </>
        }
        colSpan={6}
        empty="No playbooks pushed yet — queue one above to start the library."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[900px]"
      >
        {paged.slice.map((row) => {
          const meta = STATUS_META[row.status];
          return (
            <tr key={row.id} className={teamTableDataRowClass()}>
              <TeamTableCell compact className="max-w-[240px] font-medium">
                {row.strengthMetric}
              </TeamTableCell>
              <TeamTableCell compact className="text-[color:var(--t2)]">
                {row.sourceStore}
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t3)]">
                {row.pushedAt ?? '—'}
              </TeamTableCell>
              <TeamTableCell compact>
                <ToneChip tone={meta.tone}>{meta.label}</ToneChip>
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums">
                {row.adoptionRate != null ? `${row.adoptionRate}%` : '—'}
              </TeamTableCell>
              <TeamTableCell compact className="max-w-[220px] text-[color:var(--t2)]">
                {row.resultingImprovement ??
                  (row.status === 'queued' ? 'Awaiting approval' : '—')}
              </TeamTableCell>
            </tr>
          );
        })}
      </PeoplePagedTableShell>
    </div>
  );
}
