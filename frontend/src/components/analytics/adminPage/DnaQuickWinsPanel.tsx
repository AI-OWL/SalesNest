'use client';

import { useMemo } from 'react';
import { Target } from 'lucide-react';
import { AnalyticsCard, CardHeading, EmptyPanel, ProgressBar, ToneChip } from '@/components/analytics/analyticsUi';
import {
  DNA_GAP_THRESHOLD,
  scoreTone,
  type DnaGapRow,
  type DnaSummary,
} from '@/lib/analytics/onboardingAnalyticsDerived';

type Props = {
  summary: DnaSummary;
  gaps: DnaGapRow[];
};

function formatMissing(items: string[]): string {
  if (items.length === 0) return 'No specific fields listed';
  return items.slice(0, 4).join(' · ');
}

export function DnaQuickWinsPanel({ summary, gaps }: Props) {
  const quickWins = useMemo(
    () =>
      [...gaps]
        .filter((g) => g.score < DNA_GAP_THRESHOLD)
        .sort((a, b) => b.potential_gain - a.potential_gain || a.score - b.score)
        .slice(0, 3),
    [gaps],
  );

  if (!summary.hasGaps) {
    return (
      <AnalyticsCard className="flex h-full min-w-0 flex-col">
        <CardHeading title="Fix next" subtitle="Highest-impact gaps to raise overall DNA" />
        <EmptyPanel
          title="DNA not started"
          hint="Complete Company DNA onboarding to see prioritized gap fixes."
          minHeight={0}
        />
      </AnalyticsCard>
    );
  }

  if (quickWins.length === 0) {
    return (
      <AnalyticsCard className="flex h-full min-w-0 flex-col">
        <CardHeading title="Fix next" subtitle="Highest-impact gaps to raise overall DNA" />
        <EmptyPanel
          title="All areas on track"
          hint={`Every DNA dimension is at or above ${DNA_GAP_THRESHOLD}%.`}
          minHeight={0}
        />
      </AnalyticsCard>
    );
  }

  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col">
      <CardHeading
        title="Fix next"
        subtitle={`${summary.remainingGain}% total gain available — start with the highest-impact areas.`}
      />

      <ul className="mt-4 space-y-3">
        {quickWins.map((gap, index) => (
          <li
            key={gap.dimension}
            className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] text-[11px] font-semibold text-[color:var(--blue)]">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[color:var(--t1)]">{gap.label}</p>
                  <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">
                    Weight {gap.weight_pct}% · +{gap.potential_gain}% if filled
                  </p>
                </div>
              </div>
              <ToneChip tone={scoreTone(gap.score)}>{gap.score}%</ToneChip>
            </div>

            <div className="mt-2.5">
              <ProgressBar value={gap.score} tone={scoreTone(gap.score)} size="sm" />
            </div>

            <p className="mt-2.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
              <Target className="mr-1 inline size-3.5 text-[color:var(--blue)]" aria-hidden />
              {formatMissing(gap.missing)}
              {gap.missing.length > 4 ? ` +${gap.missing.length - 4} more` : ''}
            </p>
          </li>
        ))}
      </ul>
    </AnalyticsCard>
  );
}
