'use client';

import { Dna, ListChecks } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ProgressBar, ToneChip } from '@/components/analytics/analyticsUi';
import { AdminPill } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import {
  DNA_GAP_THRESHOLD,
  scoreTone,
  type DnaGapRow,
} from '@/lib/analytics/onboardingAnalyticsDerived';
import type { ProfileStrengthDimension } from '@/types/companyDna';
import { cn } from '@/lib/utils';

const DIMENSION_COPY: Record<ProfileStrengthDimension, string> = {
  product: 'Offer narrative, value props, and source material used in drills.',
  objections: 'Common pushback reps hear and the talk tracks to handle it.',
  icp: 'Ideal customer profile, buyer role, pains, and goals.',
  competitors: 'Who you compete with and how reps differentiate.',
  pricing: 'Pricing model, deal size context, and how reps discuss cost.',
};

type Props = {
  gap: DnaGapRow | null;
  overallPct: number;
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

function healthLabel(health: DnaGapRow['health']): string {
  if (health === 'strong') return 'On track';
  if (health === 'solid') return 'Needs polish';
  return 'Critical gap';
}

export function DnaGapDetailDialog({ gap, overallPct, onClose }: Props) {
  const open = Boolean(gap);

  if (!gap) {
    return null;
  }

  const onTrack = gap.score >= DNA_GAP_THRESHOLD;
  const pointsToThreshold = Math.max(0, DNA_GAP_THRESHOLD - gap.score);
  const projectedOverall = Math.min(100, overallPct + gap.potential_gain);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        className="flex max-h-[min(90vh,820px)] w-[calc(100%-2rem)] max-w-lg flex-col gap-0 overflow-hidden border-[color:var(--line2)] bg-[color:var(--s1)] p-0 sm:max-w-lg"
        overlayClassName="bg-black/60 backdrop-blur-md"
      >
        <div className="shrink-0 border-b border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-5 py-5 sm:px-6">
          <DialogHeader className="space-y-3 text-left">
            <div className="flex items-start gap-3 pr-8">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--bt)]">
                <Dna className="size-5 text-[color:var(--blue)]" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                  {gap.label}
                </DialogTitle>
                <DialogDescription className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">
                  {DIMENSION_COPY[gap.dimension]}
                </DialogDescription>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <AdminPill tone={scoreTone(gap.score)}>{gap.score}%</AdminPill>
                  <ToneChip tone={onTrack ? 'green' : gap.health === 'solid' ? 'amber' : 'red'}>
                    {healthLabel(gap.health)}
                  </ToneChip>
                </div>
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="sn-scrollbar-visible min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-5 py-5 sm:px-6">
          <div className="space-y-4 pb-1">
            <div className="grid grid-cols-2 gap-3">
              <MetricTile
                label="Potential gain"
                value={`+${gap.potential_gain}%`}
                hint="If this area reaches 100%"
              />
              <MetricTile
                label="DNA weight"
                value={`${gap.weight_pct}%`}
                hint="Share of overall DNA score"
              />
              {!onTrack ? (
                <MetricTile
                  label="To threshold"
                  value={`+${pointsToThreshold} pts`}
                  hint={`Reach ${DNA_GAP_THRESHOLD}% to mark on track`}
                />
              ) : (
                <MetricTile label="Status" value="On track" hint={`At or above ${DNA_GAP_THRESHOLD}%`} />
              )}
              <MetricTile
                label="Org DNA"
                value={`${overallPct}%`}
                hint={
                  onTrack
                    ? 'Current overall completeness'
                    : `Could reach ~${projectedOverall}% if filled`
                }
              />
            </div>

            <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">Area completeness</h3>
                  <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
                    {onTrack
                      ? 'This dimension meets the training readiness threshold.'
                      : `Fill gaps to reach ${DNA_GAP_THRESHOLD}% and improve coaching context.`}
                  </p>
                </div>
                <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
                  {gap.score}%
                </span>
              </div>
              <ProgressBar value={gap.score} tone={scoreTone(gap.score)} size="md" />
            </section>

            <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
              <div className="mb-3 flex items-start gap-2">
                <ListChecks className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
                <div>
                  <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">What is missing</h3>
                  <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
                    {gap.missing.length === 0
                      ? 'No specific fields flagged for this area.'
                      : `${gap.missing.length} item${gap.missing.length === 1 ? '' : 's'} to address in Company DNA.`}
                  </p>
                </div>
              </div>

              {gap.missing.length === 0 ? (
                <p className="text-[13px] text-[color:var(--t2)]">None listed.</p>
              ) : (
                <ul className="space-y-2">
                  {gap.missing.map((item) => (
                    <li
                      key={item}
                      className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-3.5 py-2.5 text-[13px] leading-relaxed text-[color:var(--t1)]"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
