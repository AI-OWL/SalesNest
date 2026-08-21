'use client';

import { useMemo } from 'react';
import { Bar, Cell, LabelList } from 'recharts';
import {
  CardHeading,
  EmptyPanel,
  ToneChip,
  AnalyticsCard,
} from '@/components/analytics/analyticsUi';
import {
  ADMIN_BAR_TRACK,
  AdminChartCard,
  AdminHBarChart,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { bandFill, type VoiceScoreBand } from '@/lib/analytics/voiceAnalyticsDerived';

const BAND_TONE: Record<VoiceScoreBand['key'], 'red' | 'amber' | 'green'> = {
  needs_coaching: 'red',
  solid: 'amber',
  strong: 'green',
};

const VALUE_LABEL = {
  fill: 'var(--t1)',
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
          name: b.label,
          full: b.label,
          count: b.count,
          pct: b.pct,
          key: b.key,
        })),
    [bands],
  );

  const maxCount = useMemo(
    () => Math.max(...chartData.map((d) => d.count), 1),
    [chartData],
  );
  const xMax = Math.max(Math.ceil(maxCount * 1.3), maxCount + 1);

  const strongPct = bands.find((b) => b.key === 'strong')?.pct ?? 0;

  if (totalScored === 0) {
    return (
      <AnalyticsCard>
        <CardHeading title="Score distribution" subtitle="Needs coaching · solid · strong" />
        <EmptyPanel title="No scored sessions" hint="Bands fill once practice is graded." minHeight={0} />
      </AnalyticsCard>
    );
  }

  const subtitle =
    scopeLabel && scopeLabel !== 'All reps'
      ? `${scopeLabel} · ${totalScored.toLocaleString()} scored sessions`
      : `${totalScored.toLocaleString()} scored sessions · ${strongPct}% strong (80+).`;

  return (
    <AdminChartCard
      title="Score distribution"
      subtitle={subtitle}
      legend={[
        { label: 'Needs coaching (below 60)', color: 'var(--r)' },
        { label: 'Solid (60 to 79)', color: 'var(--a)' },
        { label: 'Strong (80+)', color: 'var(--g)' },
      ]}
      height="sm"
      footer={
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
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
                  <span className="truncate text-[12px] font-semibold text-[color:var(--t1)]">
                    {band.label}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[11px] tabular-nums text-[color:var(--t3)]">{band.pct}%</span>
                  <ToneChip tone={BAND_TONE[band.key]}>{band.count}</ToneChip>
                </div>
              </div>
            ))}
        </div>
      }
    >
      {chartData.length === 0 ? (
        <EmptyPanel title="No band data" hint="Scored sessions will populate the chart." minHeight={0} />
      ) : (
        <AdminHBarChart
          data={chartData}
          yWidth={148}
          xDomain={[0, xMax]}
          xAllowDecimals={false}
          tooltipValueLabel="Sessions"
          tooltipTitleKey="full"
        >
          <Bar dataKey="count" maxBarSize={22} radius={[0, 8, 8, 0]} background={ADMIN_BAR_TRACK}>
            {chartData.map((d) => (
              <Cell key={d.key} fill={bandFill(d.key)} />
            ))}
            <LabelList
              dataKey="count"
              position="right"
              offset={10}
              style={VALUE_LABEL}
              formatter={(value: number, _name: string, item: { payload?: { pct?: number } }) => {
                const pct = item?.payload?.pct;
                return pct != null ? `${value} · ${pct}%` : String(value);
              }}
            />
          </Bar>
        </AdminHBarChart>
      )}
    </AdminChartCard>
  );
}
