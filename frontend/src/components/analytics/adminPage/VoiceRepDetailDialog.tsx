'use client';

import type { ReactNode } from 'react';
import { UserRound } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ProgressBar, ToneChip } from '@/components/analytics/analyticsUi';
import { AdminPill } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { VoiceCoachingThemesPanel } from '@/components/analytics/adminPage/VoiceCoachingThemesPanel';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import {
  bandFill,
  buildScoreBands,
  buildSkillRows,
  buildThemeRows,
  payloadFromRepForScope,
  scoreFill,
  scoreTone,
  type VoiceRepRow,
} from '@/lib/analytics/voiceAnalyticsDerived';
import { cn } from '@/lib/utils';

type Props = {
  rep: VoiceRepRow | null;
  payload: VoiceLiveAnalyticsPayload['per_rep'][number] | null;
  onClose: () => void;
};

function MetricTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/30 px-3.5 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">{label}</p>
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
  const open = Boolean(rep && payload);

  if (!rep || !payload) {
    return null;
  }

  const scoped = payloadFromRepForScope(payload);
  const bands = buildScoreBands(scoped);
  const skills = buildSkillRows(scoped);
  const themes = buildThemeRows(scoped);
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
                {payload.abandoned_sessions > 0 ? (
                  <p className="mt-2 text-[11px] text-[color:var(--t3)]">
                    {payload.abandoned_sessions} abandoned before finish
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
              <Section title="Skill gaps" subtitle="Lowest-scoring dimensions first.">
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

            {themes.length > 0 ? (
              <div className="-mx-1">
                <VoiceCoachingThemesPanel themes={themes} scopeLabel={rep.name} />
              </div>
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
