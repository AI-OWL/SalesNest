'use client';

import { useMemo, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { UserRound } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ProgressBar, ToneChip } from '@/components/analytics/analyticsUi';
import { AdminPill } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { adminTrainingScenariosQueryKey } from '@/components/library/LibraryTrainingScenariosSection';
import {
  fetchAdminTrainingScenarioStarters,
  fetchAdminTrainingScenarios,
} from '@/features/hatch-admin/api';
import { useAuthStore } from '@/store/authStore';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import { buildCoachingQueue } from '@/lib/analytics/voiceCoachingQueue';
import {
  bandFill,
  buildScoreBands,
  buildSkillRows,
  payloadFromRepForScope,
  scoreFill,
  scoreTone,
  type VoiceRepRow,
} from '@/lib/analytics/voiceAnalyticsDerived';
import { cn } from '@/lib/utils';

const TRAINING_HUB_PATH = '/training';

type Props = {
  rep: VoiceRepRow | null;
  payload: VoiceLiveAnalyticsPayload['per_rep'][number] | null;
  onClose: () => void;
};

function MetricTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/30 px-3.5 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">{label}</p>
      <p className="mt-1 text-[20px] font-semibold tabular-nums leading-none tracking-[-0.02em] text-[color:var(--t1)]">
        {value}
      </p>
      {hint ? <p className="mt-1 text-[11px] text-[color:var(--t2)]">{hint}</p> : null}
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
      <div className="mb-3">
        <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">{subtitle}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function VoiceRepDetailDialog({ rep, payload, onClose }: Props) {
  const router = useRouter();
  const open = Boolean(rep && payload);
  const userId = useAuthStore((s) => s.user?.id);

  const scenariosQuery = useQuery({
    queryKey: adminTrainingScenariosQueryKey(userId),
    queryFn: async () => {
      const res = await fetchAdminTrainingScenarios();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load scenarios');
      return res.data.scenarios;
    },
    enabled: open && Boolean(userId),
    staleTime: 60_000,
    refetchOnMount: 'always',
  });

  const startersQuery = useQuery({
    queryKey: ['admin-training-scenario-starters', userId ?? 'anonymous'],
    queryFn: async () => {
      const res = await fetchAdminTrainingScenarioStarters();
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load starters');
      return res.data.starters;
    },
    enabled: open && Boolean(userId),
    staleTime: 120_000,
    refetchOnMount: 'always',
  });

  const queueRow = useMemo(() => {
    if (!payload) return null;
    const rows = buildCoachingQueue(
      [payload],
      scenariosQuery.data ?? [],
      startersQuery.data ?? [],
      { includeAll: true },
    );
    return rows[0] ?? null;
  }, [payload, scenariosQuery.data, startersQuery.data]);

  if (!rep || !payload) {
    return null;
  }

  const scoped = payloadFromRepForScope(payload);
  const bands = buildScoreBands(scoped);
  const skills = buildSkillRows(scoped);
  const completionPct =
    payload.session_count > 0
      ? Math.round((payload.completed_sessions / payload.session_count) * 100)
      : null;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        className="flex max-h-[min(90vh,820px)] w-[calc(100%-2rem)] max-w-xl flex-col gap-0 overflow-hidden border-[color:var(--line2)] bg-[color:var(--s1)] p-0 sm:max-w-xl"
        overlayClassName="bg-black/60 backdrop-blur-md"
      >
        <div className="shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-5 py-5 sm:px-6">
          <DialogHeader className="space-y-3 text-left">
            <div className="flex items-start gap-3 pr-8">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--bt)]">
                <UserRound className="size-5 text-[color:var(--blue)]" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                  {rep.name}
                </DialogTitle>
                <DialogDescription className="mt-1 text-[13px] text-[color:var(--t2)]">
                  Voice training breakdown for the selected period.
                </DialogDescription>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <AdminPill tone={rep.statusTone}>{rep.statusLabel}</AdminPill>
                  {rep.avgScore != null ? (
                    <ToneChip tone={scoreTone(rep.avgScore)}>Avg {rep.avgScore}</ToneChip>
                  ) : null}
                </div>
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="sn-scrollbar-visible min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-5 py-5 sm:px-6">
          <div className="space-y-4 pb-1">
            <div className="grid grid-cols-2 gap-3">
              <MetricTile label="Sessions" value={String(payload.session_count)} hint="Total practice" />
              <MetricTile
                label="Completed"
                value={String(payload.completed_sessions)}
                hint={completionPct != null ? `${completionPct}% completion` : undefined}
              />
              <MetricTile label="Scored" value={String(payload.scored_sessions)} />
              <MetricTile
                label="Voice / text"
                value={`${payload.voice_sessions} / ${payload.text_sessions}`}
              />
            </div>

            {rep.weakestSkill ? (
              <div className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] bg-[color:var(--bt)]/25 px-4 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">
                  Focus area
                </p>
                <p className="mt-1 text-[14px] font-semibold leading-snug text-[color:var(--t1)]">
                  {rep.weakestSkill}
                </p>
                {rep.weakestScore != null ? (
                  <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">Score {rep.weakestScore}</p>
                ) : null}
              </div>
            ) : null}

            {completionPct != null ? (
              <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-4 py-3">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-semibold text-[color:var(--t1)]">Completion rate</span>
                  <span className="tabular-nums text-[color:var(--t2)]">{completionPct}%</span>
                </div>
                <div className="mt-2">
                  <ProgressBar value={completionPct} tone={completionPct >= 80 ? 'info' : 'amber'} size="sm" />
                </div>
                {payload.abandoned_sessions > 0 || (payload.dropped_sessions ?? 0) > 0 ? (
                  <p className="mt-2 text-[11px] text-[color:var(--t2)]">
                    {payload.abandoned_sessions > 0
                      ? `${payload.abandoned_sessions} abandoned with duration`
                      : null}
                    {payload.abandoned_sessions > 0 && (payload.dropped_sessions ?? 0) > 0
                      ? ' · '
                      : ''}
                    {(payload.dropped_sessions ?? 0) > 0
                      ? `${payload.dropped_sessions} dropped/failed${
                          payload.dropped_rate_pct != null
                            ? ` (${payload.dropped_rate_pct}%)`
                            : ''
                        }`
                      : null}
                  </p>
                ) : null}
              </div>
            ) : null}

            {payload.scored_sessions > 0 && bands.some((b) => b.count > 0) ? (
              <Section title="Score distribution" subtitle="How this rep's graded sessions break down.">
                <div className="flex h-2 overflow-hidden rounded-full bg-[color:var(--s3)]">
                  {bands
                    .filter((b) => b.count > 0)
                    .map((b) => (
                      <div
                        key={b.key}
                        className="h-full"
                        style={{ width: `${b.pct}%`, background: bandFill(b.key) }}
                        title={`${b.label}: ${b.count}`}
                      />
                    ))}
                </div>
                <div className="mt-3 space-y-2">
                  {bands
                    .filter((b) => b.count > 0)
                    .map((b) => (
                      <div key={b.key} className="flex items-center justify-between text-[12px]">
                        <span className="text-[color:var(--t2)]">{b.label}</span>
                        <span className="tabular-nums font-medium text-[color:var(--t1)]">
                          {b.count} ({b.pct}%)
                        </span>
                      </div>
                    ))}
                </div>
              </Section>
            ) : null}

            {skills.length > 0 ? (
              <Section title="Skill gaps" subtitle="Lowest scoring dimensions first.">
                <ul className="space-y-3">
                  {skills.slice(0, 6).map((skill) => (
                    <li key={skill.label}>
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="min-w-0 font-medium leading-snug text-[color:var(--t1)]">
                          {skill.label}
                        </span>
                        <span className="shrink-0 tabular-nums text-[color:var(--t2)]">{skill.avgScore}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${skill.avgScore}%`, background: scoreFill(skill.avgScore) }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}

            {queueRow ? (
              <Section
                title="Recommended drill"
                subtitle="Assign a Training Hub scenario matched to this rep's weakest skill."
              >
                <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                  {queueRow.alreadyAssigned && queueRow.assignedScenarioTitle
                    ? `Already assigned: ${queueRow.assignedScenarioTitle}`
                    : queueRow.matchedScenario?.title ??
                      queueRow.recommendedStarter ??
                      'Generate a scenario from your Company DNA starters.'}
                </p>
                <button
                  type="button"
                  onClick={() => router.push(TRAINING_HUB_PATH)}
                  className="mt-3 inline-flex h-9 items-center rounded-[10px] bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white hover:opacity-90"
                >
                  Assign practice
                </button>
              </Section>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
