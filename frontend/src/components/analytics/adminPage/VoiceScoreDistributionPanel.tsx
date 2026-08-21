'use client';

import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  AnalyticsCard,
  CardHeading,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  ChartTooltip,
  EmptyPanel,
  ToneChip,
} from '@/components/analytics/analyticsUi';
import { bandFill, type VoiceScoreBand } from '@/lib/analytics/voiceAnalyticsDerived';

const BAND_TONE: Record<VoiceScoreBand['key'], 'red' | 'amber' | 'green'> = {
  needs_coaching: 'red',
  solid: 'amber',
  strong: 'green',
};

const VALUE_LABEL = {
  fill: 'var(--t2)',
  fontSize: 12,
  fontWeight: 600,
} as const;

type Props = {
  bands: VoiceScoreBand[];
  totalScored: number;
  scopeLabel?: string;
};

export function VoiceScoreDistributionPanel({ bands, totalScored, scopeLabel }: Props) {
  const chartData = useMemo(
    () =>
      bands
        .filter((b) => b.count > 0)
        .map((b) => ({
          label: b.label,
          count: b.count,
          pct: b.pct,
          key: b.key,
        })),
    [bands],
  );

  const strongPct = bands.find((b) => b.key === 'strong')?.pct ?? 0;

  if (totalScored === 0) {
    return (
      <AnalyticsCard>
        <CardHeading title="Score distribution" subtitle="Needs coaching · solid · strong" />
        <EmptyPanel title="No scored sessions" hint="Bands fill once practice is graded." minHeight={0} />
      </AnalyticsCard>
    );
  }

  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col">
      <CardHeading
        title="Score distribution"
        subtitle={
          scopeLabel && scopeLabel !== 'All reps'
            ? `${scopeLabel} · ${totalScored.toLocaleString()} scored sessions`
            : `${totalScored.toLocaleString()} scored sessions · ${strongPct}% strong (80+).`
        }
      />

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_minmax(0,280px)] lg:items-center">
        <div className="h-[220px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }} barCategoryGap="28%">
              <CartesianGrid {...CHART_GRID} vertical={false} />
              <XAxis dataKey="label" {...CHART_AXIS} tickMargin={8} interval={0} />
              <YAxis allowDecimals={false} {...CHART_AXIS} width={32} />
              <Tooltip
                cursor={CHART_CURSOR}
                content={<ChartTooltip titleKey="label" valueLabel="Sessions" />}
              />
              <Bar dataKey="count" maxBarSize={48} radius={[8, 8, 0, 0]}>
                {chartData.map((d) => (
                  <Cell key={d.key} fill={bandFill(d.key)} />
                ))}
                <LabelList dataKey="count" position="top" offset={6} style={VALUE_LABEL} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="space-y-2">
          {bands
            .filter((b) => b.count > 0)
            .map((band) => (
              <div
                key={band.key}
                className="flex items-center justify-between gap-3 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ background: bandFill(band.key) }}
                    aria-hidden
                  />
                  <span className="text-[12px] font-semibold text-[color:var(--t1)]">{band.label}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] tabular-nums text-[color:var(--t3)]">{band.pct}%</span>
                  <ToneChip tone={BAND_TONE[band.key]}>{band.count}</ToneChip>
                </div>
              </div>
            ))}
          <p className="pt-1 text-[11px] leading-relaxed text-[color:var(--t3)]">
            Below 60 needs coaching · 60–79 solid · 80+ strong.
          </p>
        </div>
      </div>
    </AnalyticsCard>
  );
}
