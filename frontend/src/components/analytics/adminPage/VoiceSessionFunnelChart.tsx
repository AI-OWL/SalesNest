'use client';

import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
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
};

export function VoiceSessionFunnelChart({ steps, abandoned }: Props) {
  const chartData = useMemo(
    () =>
      steps.map((s, idx) => ({
        idx: String(idx + 1).padStart(2, '0'),
        label: s.label,
        reach: s.reachPct,
        count: s.count,
        drop: s.dropPct,
      })),
    [steps],
  );

  const biggestDrop = useMemo(() => {
    let best: { label: string; drop: number } | null = null;
    for (const s of steps) {
      if (s.dropPct != null && s.dropPct > 0 && (best == null || s.dropPct > best.drop)) {
        best = { label: s.label, drop: s.dropPct };
      }
    }
    return best;
  }, [steps]);

  const started = steps[0]?.count ?? 0;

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
    <AnalyticsCard className="min-w-0">
      <CardHeading
        title="Session funnel"
        subtitle={
          biggestDrop
            ? `Largest drop before "${biggestDrop.label}" (−${biggestDrop.drop}% reach).`
            : `Started ${started.toLocaleString()} · ${abandoned} abandoned before completion.`
        }
      />
      <div className="mt-4 h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
            <defs>
              <linearGradient id="voiceFunnelFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--purple)" stopOpacity={0.2} />
                <stop offset="100%" stopColor="var(--purple)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid {...CHART_GRID} vertical={false} />
            <XAxis dataKey="label" {...CHART_AXIS} tickMargin={8} />
            <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} {...CHART_AXIS} width={36} />
            <Tooltip
              cursor={CHART_CURSOR}
              content={<ChartTooltip titleKey="label" suffix="%" valueLabel="Reach" />}
            />
            <Legend
              verticalAlign="top"
              height={28}
              iconType="circle"
              iconSize={8}
              formatter={() => (
                <span className="text-[12px] text-[color:var(--t2)]">Reach (% of started)</span>
              )}
            />
            <Area
              type="monotone"
              dataKey="reach"
              name="Reach"
              stroke="var(--purple)"
              strokeWidth={2}
              fill="url(#voiceFunnelFill)"
              dot={{ r: 4, strokeWidth: 0, fill: 'var(--purple)' }}
              activeDot={{ r: 6 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {steps.map((step) => (
          <div
            key={step.key}
            className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-3 py-2 text-center"
          >
            <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              {step.label}
            </p>
            <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
              {step.count.toLocaleString()}
            </p>
            <p className="text-[11px] tabular-nums text-[color:var(--t2)]">{step.reachPct}% reach</p>
          </div>
        ))}
      </div>
    </AnalyticsCard>
  );
}
