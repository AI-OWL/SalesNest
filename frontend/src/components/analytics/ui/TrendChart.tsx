'use client';

import { useId } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnalyticsChartTooltip } from '@/components/analytics/ui/ChartCard';
import { useChartMotion } from '@/components/analytics/ui/chartMotion';
import { MOTION } from '@/components/analytics/ui/motion';
import { EmptyState } from '@/components/analytics/ui/EmptyState';

export type TrendPoint = {
  label: string;
  current: number | null;
  previous?: number | null;
};

export function TrendChart({
  points,
  currentLabel = 'This period',
  previousLabel = 'Previous period',
  suffix = '',
  emptyTitle = 'No trend yet',
  emptyHint = 'Scores show up after a few days of activity.',
  cardDelaySeconds = 0,
}: {
  points: TrendPoint[];
  currentLabel?: string;
  previousLabel?: string;
  suffix?: string;
  emptyTitle?: string;
  emptyHint?: string;
  cardDelaySeconds?: number;
}) {
  const lineMotion = useChartMotion(cardDelaySeconds, MOTION.chartLineOffset);
  const prevMotion = useChartMotion(cardDelaySeconds, MOTION.chartLineOffset);
  const fillId = useId().replace(/:/g, '');
  const hasCurrent = points.some((point) => point.current != null);
  const hasPrevious = points.some((point) => point.previous != null);

  if (!hasCurrent) {
    return <EmptyState title={emptyTitle} hint={emptyHint} />;
  }

  return (
    <div className="h-[220px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--blue)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--line2)" vertical={false} strokeOpacity={0.7} />
          <XAxis
            dataKey="label"
            tick={{ fill: 'var(--t2)', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            minTickGap={24}
          />
          <YAxis
            tick={{ fill: 'var(--t2)', fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={36}
            tickFormatter={(value) => `${value}${suffix}`}
          />
          <Tooltip
            cursor={{ stroke: 'var(--line2)' }}
            content={<AnalyticsChartTooltip />}
          />
          <Area
            type="monotone"
            dataKey="current"
            name={currentLabel}
            stroke="var(--blue)"
            strokeWidth={2}
            fill={`url(#${fillId})`}
            dot={false}
            connectNulls
            isAnimationActive={lineMotion.isAnimationActive}
            animationDuration={lineMotion.animationDuration}
            animationEasing={lineMotion.animationEasing}
            animationBegin={lineMotion.animationBegin}
          />
          {hasPrevious ? (
            <Line
              type="monotone"
              dataKey="previous"
              name={previousLabel}
              stroke="var(--t3)"
              strokeWidth={1.75}
              strokeDasharray="5 4"
              dot={false}
              connectNulls
              isAnimationActive={prevMotion.isAnimationActive}
              animationDuration={prevMotion.animationDuration}
              animationEasing={prevMotion.animationEasing}
              animationBegin={prevMotion.animationBegin}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
