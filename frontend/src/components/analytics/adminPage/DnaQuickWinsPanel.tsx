'use client';

import { useMemo } from 'react';
import { Target } from 'lucide-react';
import { A_META, ProgressBar, ToneChip } from '@/components/analytics/analyticsUi';
import { AdminBlock } from '@/components/analytics/adminPage/adminAnalyticsShared';
import {
  DNA_GAP_THRESHOLD,
  scoreTone,
  type DnaGapRow,
  type DnaSummary,
} from '@/lib/analytics/onboardingAnalyticsDerived';
import { cn } from '@/lib/utils';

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

  return (
    <AdminBlock
      title="Fix next"
      subtitle="Highest-impact DNA gaps to close first."
      className="h-full"
    >
      {!summary.hasGaps ? (
        <p className={cn('max-w-[48ch]', A_META)}>
          Complete Company DNA onboarding to see prioritized gap fixes.
        </p>
      ) : quickWins.length === 0 ? (
        <p className={cn('max-w-[48ch]', A_META)}>
          Every DNA dimension is at or above {DNA_GAP_THRESHOLD}%. Nothing blocking here.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {quickWins.map((gap, index) => (
            <li
              key={gap.dimension}
              className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--t3)_34%,var(--s3))] bg-[color:var(--s3)] px-3.5 py-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] text-[11px] font-semibold text-[color:var(--blue)]">
                    {index + 1}
                  </span>
                  <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                    {gap.label}
                  </p>
                </div>
                <ToneChip tone={scoreTone(gap.score)}>{gap.score}%</ToneChip>
              </div>
              <div className="mt-2">
                <ProgressBar value={gap.score} tone={scoreTone(gap.score)} size="sm" />
              </div>
              <p className="mt-2 text-[12px] leading-relaxed text-[color:var(--t2)]">
                <Target className="mr-1 inline size-3.5 text-[color:var(--blue)]" aria-hidden />
                {formatMissing(gap.missing)}
                {gap.missing.length > 4 ? ` +${gap.missing.length - 4} more` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </AdminBlock>
  );
}
