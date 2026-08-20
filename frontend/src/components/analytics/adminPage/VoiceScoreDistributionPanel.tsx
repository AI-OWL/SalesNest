'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnalyticsCard, CardHeading, EmptyPanel, ToneChip } from '@/components/analytics/analyticsUi';
import { DonutChart, type DonutChartSegment } from '@/components/ui/donut-chart';
import { bandFill, type VoiceScoreBand } from '@/lib/analytics/voiceAnalyticsDerived';
import { cn } from '@/lib/utils';

const BAND_TONE: Record<VoiceScoreBand['key'], 'red' | 'amber' | 'green'> = {
  needs_coaching: 'red',
  solid: 'amber',
  strong: 'green',
};

const ALL_BANDS: VoiceScoreBand['key'][] = ['needs_coaching', 'solid', 'strong'];

type Props = {
  bands: VoiceScoreBand[];
  totalScored: number;
};

export function VoiceScoreDistributionPanel({ bands, totalScored }: Props) {
  const bandMap = useMemo(() => new Map(bands.map((b) => [b.key, b])), [bands]);

  const defaultFocus = useMemo(() => {
    for (const key of ALL_BANDS) {
      const band = bandMap.get(key);
      if (band && band.count > 0) return key;
    }
    return 'strong' as const;
  }, [bandMap]);

  const [focused, setFocused] = useState<VoiceScoreBand['key']>(defaultFocus);

  useEffect(() => {
    setFocused(defaultFocus);
  }, [defaultFocus, totalScored]);

  const activeBand = bandMap.get(focused);

  const segments: DonutChartSegment[] = useMemo(
    () =>
      bands
        .filter((b) => b.count > 0)
        .map((b) => ({
          value: b.count,
          color: bandFill(b.key),
          label: b.label,
        })),
    [bands],
  );

  const strongPct = bandMap.get('strong')?.pct ?? 0;

  if (totalScored === 0) {
    return (
      <AnalyticsCard>
        <CardHeading title="Score distribution" subtitle="Needs coaching · solid · strong" />
        <EmptyPanel title="No scored sessions" hint="Bands fill once practice is graded." minHeight={0} />
      </AnalyticsCard>
    );
  }

  return (
    <AnalyticsCard className="min-w-0">
      <CardHeading
        title="Score distribution"
        subtitle={`${totalScored.toLocaleString()} scored sessions · ${strongPct}% strong (80+).`}
      />

      <div className="mt-4 space-y-4">
        <div className="flex h-1.5 overflow-hidden rounded-full bg-[color:var(--s2)]">
          {ALL_BANDS.map((key) => {
            const band = bandMap.get(key);
            if (!band || band.count <= 0) return null;
            const active = focused === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFocused(key)}
                className={cn('h-full transition-opacity', active ? 'opacity-100' : 'opacity-75 hover:opacity-100')}
                style={{ width: `${band.pct}%`, background: bandFill(key) }}
                title={`${band.label}: ${band.count}`}
                aria-label={`${band.label}, ${band.count} sessions`}
              />
            );
          })}
        </div>

        <div className="flex items-start gap-4">
          <div className="shrink-0 pt-0.5">
            <DonutChart
              data={segments}
              size={108}
              strokeWidth={13}
              highlightOnHover
              peerHoveredLabel={activeBand?.label ?? null}
              onSegmentHover={(seg) => {
                if (!seg) return;
                const match = bands.find((b) => b.label === seg.label);
                if (match) setFocused(match.key);
              }}
              centerContent={
                <div className="text-center">
                  <p className="text-[18px] font-semibold tabular-nums leading-none text-[color:var(--t1)]">
                    {totalScored}
                  </p>
                  <p className="mt-1 text-[9px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
                    Scored
                  </p>
                </div>
              }
            />
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            {ALL_BANDS.map((key) => {
              const band = bandMap.get(key);
              if (!band || band.count <= 0) return null;
              const active = focused === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFocused(key)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-[10px] border px-3 py-2.5 text-left transition-colors',
                    active
                      ? 'border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] bg-[color:var(--bt)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s2)]/25 hover:bg-[color:var(--s2)]/40',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: bandFill(key) }}
                      aria-hidden
                    />
                    <span className="truncate text-[12px] font-semibold text-[color:var(--t1)]">
                      {band.label}
                    </span>
                    <span className="text-[11px] tabular-nums text-[color:var(--t3)]">{band.pct}%</span>
                  </div>
                  <ToneChip tone={BAND_TONE[key]}>{band.count}</ToneChip>
                </button>
              );
            })}

            <p className="pt-1 text-[11px] leading-relaxed text-[color:var(--t3)]">
              Below 60 needs coaching · 60–79 solid · 80+ strong.
            </p>
          </div>
        </div>
      </div>
    </AnalyticsCard>
  );
}
