'use client';

import { AlertCircle, BookOpen, CheckCircle2, Dna, Lightbulb } from 'lucide-react';
import { AnalyticsCard, CardHeading, ProgressBar, ToneChip } from '@/components/analytics/analyticsUi';
import { DNA_GAP_THRESHOLD, type DnaSummary } from '@/lib/analytics/onboardingAnalyticsDerived';
import { cn } from '@/lib/utils';

type Props = {
  summary: DnaSummary;
};

type Gate = {
  id: string;
  label: string;
  detail: string;
  met: boolean;
  icon: typeof Dna;
};

function GateRow({ gate }: { gate: Gate }) {
  const Icon = gate.icon;
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-[10px] border px-3.5 py-3',
        gate.met
          ? 'border-[color:color-mix(in_oklab,var(--g)_24%,var(--line2))] bg-[color:var(--gt)]/20'
          : 'border-[color:var(--line2)] bg-[color:var(--s2)]/25',
      )}
    >
      <Icon
        className={cn('mt-0.5 size-4 shrink-0', gate.met ? 'text-[color:var(--g)]' : 'text-[color:var(--a)]')}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sn-xs font-semibold text-[color:var(--t1)]">{gate.label}</p>
          {gate.met ? (
            <CheckCircle2 className="size-4 shrink-0 text-[color:var(--g)]" aria-label="Complete" />
          ) : (
            <AlertCircle className="size-4 shrink-0 text-[color:var(--a)]" aria-label="Incomplete" />
          )}
        </div>
        <p className="mt-0.5 text-sn-xs leading-relaxed text-[color:var(--t2)]">{gate.detail}</p>
      </div>
    </div>
  );
}

export function DnaReadinessBlockersPanel({ summary }: Props) {
  const dnaMet = summary.overallPct >= summary.dnaThreshold;
  const areasMet = summary.onTrackCount >= 5;

  const gates: Gate[] = [
    {
      id: 'dna',
      label: 'DNA completeness',
      detail: dnaMet
        ? `${summary.overallPct}%, meets the ${summary.dnaThreshold}% minimum.`
        : `${summary.overallPct}% of ${summary.dnaThreshold}% required · ${summary.remainingGain}% gain still available.`,
      met: dnaMet,
      icon: Dna,
    },
    {
      id: 'areas',
      label: 'Area coverage',
      detail: areasMet
        ? 'All five DNA dimensions are on track.'
        : `${summary.onTrackCount}/5 areas at ≥${DNA_GAP_THRESHOLD}%. Fill weak spots in Company Information.`,
      met: areasMet,
      icon: CheckCircle2,
    },
    {
      id: 'course',
      label: 'Published training',
      detail: summary.hasPublishedCourse
        ? `${summary.publishedCourseCount} live training program${summary.publishedCourseCount === 1 ? '' : 's'} available for reps.`
        : 'Publish at least one training program so reps can start.',
      met: summary.hasPublishedCourse,
      icon: BookOpen,
    },
  ];

  const blockers = gates.filter((g) => !g.met);

  return (
    <AnalyticsCard className="min-w-0">
      <CardHeading
        title="Readiness blockers"
        subtitle={
          summary.orgReady
            ? 'Everything is ready. Reps can start training.'
            : `${blockers.length} blocker${blockers.length === 1 ? '' : 's'} before the org is training ready.`
        }
      />

      <div className="mt-3 space-y-2.5">
        <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sn-xs font-semibold text-[color:var(--t1)]">Overall DNA progress</span>
            <ToneChip tone={dnaMet ? 'green' : 'amber'}>{summary.overallPct}%</ToneChip>
          </div>
          <div className="mt-2.5">
            <ProgressBar value={summary.overallPct} tone={dnaMet ? 'info' : 'amber'} size="sm" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 lg:grid-cols-3">
          {gates.map((gate) => (
            <GateRow key={gate.id} gate={gate} />
          ))}
        </div>

        {summary.coachTips.length > 0 ? (
          <div className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--blue)_20%,var(--line2))] bg-[color:var(--bt)]/25 px-4 py-3.5">
            <p className="flex items-center gap-1.5 text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">
              <Lightbulb className="size-3.5" aria-hidden />
              Suggested next steps
            </p>
            <ul className="mt-2 space-y-1.5">
              {summary.coachTips.slice(0, 3).map((tip) => (
                <li key={tip} className="text-sn-xs leading-relaxed text-[color:var(--t1)]">
                  {tip}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </AnalyticsCard>
  );
}
