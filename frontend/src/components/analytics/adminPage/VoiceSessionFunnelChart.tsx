'use client';

import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AnalyticsCard,
  CardHeading,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  ChartTooltip,
  EmptyPanel,
} from '@/components/analytics/analyticsUi';
import type { VoiceFunnelStep } from '@/lib/analytics/voiceAnalyticsDerived';

type Props = {
  steps: VoiceFunnelStep[];
  abandoned: number;
  scopeLabel?: string;
};

export function VoiceSessionFunnelChart({ steps, abandoned, scopeLabel }: Props) {
  const chartData = useMemo(
    () =>
      steps.map((s) => ({
        label: s.label,
        reach: s.reachPct,
        count: s.count,
      })),
    [steps],
  );

  const started = steps[0]?.count ?? 0;

  const biggestDrop = useMemo(() => {
    let best: { label: string; drop: number } | null = null;
    for (const s of steps) {
      if (s.dropPct != null && s.dropPct > 0 && (best == null || s.dropPct > best.drop)) {
        best = { label: s.label, drop: s.dropPct };
      }
    }
    return best;
  }, [steps]);

  if (started === 0) {
    return (
      <AnalyticsCard>
        <CardHeading title="Session funnel" subtitle="Started → completed → scored" />
        <EmptyPanel
          title="No practice yet"
          hint="When reps start voice or text training, this funnel fills."
          minHeight={0}
        />
      </AnalyticsCard>
    );
  }

  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col">
      <CardHeading
        title="Session funnel"
        subtitle={
          scopeLabel && scopeLabel !== 'All reps'
            ? `${scopeLabel} · reach % of started sessions`
            : biggestDrop
              ? `Largest drop before "${biggestDrop.label}" (−${biggestDrop.drop}% reach).`
              : `Started ${started.toLocaleString()} · ${abandoned} abandoned.`
        }
      />
      <div className="mt-4 h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <defs>
              <linearGradient id="voiceFunnelBlueFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid {...CHART_GRID} vertical={false} />
            <XAxis dataKey="label" {...CHART_AXIS} tickMargin={8} />
            <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} {...CHART_AXIS} width={36} />
            <Tooltip
              cursor={CHART_CURSOR}
              content={<ChartTooltip titleKey="label" suffix="%" valueLabel="Reach" />}
            />
            <Area
              type="monotone"
              dataKey="reach"
              name="Reach"
              stroke="var(--blue)"
              strokeWidth={2}
              fill="url(#voiceFunnelBlueFill)"
              dot={{ r: 4, strokeWidth: 0, fill: 'var(--blue)' }}
              activeDot={{ r: 6, fill: 'var(--blue-h)' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-[11px] tabular-nums text-[color:var(--t3)]">
        {steps.map((s) => `${s.label} ${s.count.toLocaleString()} (${s.reachPct}%)`).join(' · ')}
        {abandoned > 0 ? ` · ${abandoned.toLocaleString()} abandoned` : ''}
      </p>
    </AnalyticsCard>
  );
}
