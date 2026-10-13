'use client';

import { useId } from 'react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { useChartMotion } from '@/components/analytics/ui/chartMotion';
import { GhostSparkline } from '@/components/analytics/ui/EmptyState';
import { MOTION } from '@/components/analytics/ui/motion';

export function SparklineChart({
  values,
  emptyLabel = 'No trend yet',
  cardDelaySeconds = 0,
}: {
  values?: Array<number | null | undefined> | null;
  emptyLabel?: string;
  cardDelaySeconds?: number;
}) {
  const id = useId().replace(/:/g, '');
  const motion = useChartMotion(cardDelaySeconds, MOTION.sparkLineOffset);
  const points = (values ?? []).filter((value): value is number => typeof value === 'number' && Number.isFinite(value));

  if (points.length < 2) {
    return <GhostSparkline label={emptyLabel} />;
  }

  const data = points.map((value, index) => ({ index, value }));

  return (
    <div className="h-9 w-full min-w-0" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke="var(--blue)"
            strokeWidth={1.5}
            fill={`url(#${id})`}
            dot={false}
            isAnimationActive={motion.isAnimationActive}
            animationDuration={motion.animationDuration}
            animationEasing={motion.animationEasing}
            animationBegin={motion.animationBegin}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
