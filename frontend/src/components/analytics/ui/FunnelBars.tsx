'use client';

import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AnalyticsChartTooltip } from '@/components/analytics/ui/ChartCard';
import { useChartMotion } from '@/components/analytics/ui/chartMotion';
import { MOTION } from '@/components/analytics/ui/motion';
import { EmptyState } from '@/components/analytics/ui/EmptyState';

export type FunnelStep = {
  label: string;
  count: number;
  pct: number;
};

export function FunnelBars({
  steps,
  barFills,
  emptyTitle = 'No funnel yet',
  emptyHint = 'Shows up after assignment.',
  cardDelaySeconds = 0,
  tooltipCursor = true,
}: {
  steps: FunnelStep[];
  /** Per-step bar fill; length should match `steps` (falls back to blue). */
  barFills?: string[];
  emptyTitle?: string;
  emptyHint?: string;
  cardDelaySeconds?: number;
  tooltipCursor?: boolean;
}) {
  const motion = useChartMotion(cardDelaySeconds, MOTION.funnelOffset);
  const hasSignal = steps.some((step) => step.count > 0);

  if (!hasSignal) {
    return <EmptyState title={emptyTitle} hint={emptyHint} />;
  }

  return (
    <div className="w-full min-w-0" style={{ height: Math.max(160, steps.length * 48) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={steps}
          layout="vertical"
          margin={{ top: 4, right: 72, left: 4, bottom: 4 }}
          barCategoryGap="28%"
        >
          <XAxis type="number" hide domain={[0, 'dataMax']} />
          <YAxis
            type="category"
            dataKey="label"
            width={112}
            axisLine={false}
            tickLine={false}
            tick={{ fill: 'var(--t1)', fontSize: 12 }}
          />
          <Tooltip
            cursor={
              tooltipCursor ? { fill: 'color-mix(in oklab, var(--blue) 8%, transparent)' } : false
            }
            content={<AnalyticsChartTooltip />}
          />
          <Bar
            dataKey="count"
            name="People"
            fill="var(--blue)"
            radius={[0, 8, 8, 0]}
            barSize={14}
            background={{ fill: 'color-mix(in oklab, var(--line2) 65%, transparent)', radius: 8 }}
            isAnimationActive={motion.isAnimationActive}
            animationDuration={motion.animationDuration}
            animationEasing={motion.animationEasing}
            animationBegin={motion.animationBegin}
          >
            {barFills?.length
              ? steps.map((step, i) => (
                  <Cell key={step.label} fill={barFills[i] ?? barFills[barFills.length - 1] ?? 'var(--blue)'} />
                ))
              : null}
            <LabelList
              dataKey="pct"
              position="right"
              formatter={(value: number) => `${value}%`}
              className="fill-[color:var(--t2)] text-[11px]"
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
