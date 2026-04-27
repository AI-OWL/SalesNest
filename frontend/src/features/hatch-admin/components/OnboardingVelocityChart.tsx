'use client';

import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { VelocityPoint } from '@/features/hatch-admin/types/commandCenterTypes';

type ChartRow = VelocityPoint & {
  label: string;
  deltaPrev: number | null;
};

const AMBER_STROKE = '#d97706';
const INDIGO_REF = '#4f46e5';

const FALLBACK: VelocityPoint[] = [0, 1, 2, 3].map((i) => ({
  week: `Week ${i + 1}`,
  avg_days: ([12, 11, 10, 9][i] ?? 10) as number,
}));

function toChartData(points: VelocityPoint[]): ChartRow[] {
  const src = points.length > 0 ? points : FALLBACK;
  return src.map((p, i) => ({
    ...p,
    label: (p.week && p.week.length > 0 ? p.week : `P${i + 1}`).slice(0, 14),
    deltaPrev: i > 0 ? p.avg_days - src[i - 1]!.avg_days : null,
  }));
}

export type OnboardingVelocityChartProps = {
  points: VelocityPoint[];
};

/** Area chart — time-to-first-sim trend (lower = faster onboarding). */
export function OnboardingVelocityChart({ points }: OnboardingVelocityChartProps) {
  const data = useMemo(() => toChartData(points), [points]);
  const yMax = useMemo(() => {
    const m = Math.max(4, ...data.map((d) => d.avg_days), 7);
    return Math.ceil(m * 1.12);
  }, [data]);

  return (
    <div className="h-[248px] w-full min-h-[220px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="velocityAreaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={AMBER_STROKE} stopOpacity={0.35} />
              <stop offset="70%" stopColor={AMBER_STROKE} stopOpacity={0.08} />
              <stop offset="100%" stopColor={AMBER_STROKE} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="4 6" stroke="rgba(148,163,184,0.25)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: '#9ca3af', fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            interval={0}
          />
          <YAxis
            width={36}
            domain={[0, yMax]}
            tickCount={5}
            allowDecimals={false}
            tickFormatter={(v) => `${v}d`}
            tick={{ fill: '#9ca3af', fontSize: 10 }}
            axisLine={false}
            tickLine={false}
          />
          <ReferenceLine
            y={7}
            stroke={INDIGO_REF}
            strokeDasharray="5 4"
            strokeWidth={1}
            label={{ value: '7d target', fill: '#9ca3af', fontSize: 9 }}
          />
          <Tooltip
            cursor={{ stroke: AMBER_STROKE, strokeWidth: 1, strokeDasharray: '4 4' }}
            content={({ active, payload }) => {
              if (!active || !payload?.[0]) return null;
              const row = payload[0].payload as ChartRow;
              const d = row.deltaPrev;
              return (
                <div className="max-w-[260px] rounded-xl border border-border bg-popover px-3 py-2.5 text-left text-popover-foreground shadow-xl">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    {row.week || row.label}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-foreground">
                    {Math.round(row.avg_days)} days to first pitch simulation
                  </p>
                  <p className="mt-1 text-xs leading-snug text-muted-foreground">
                    {d === null
                      ? 'Baseline in this window.'
                      : d === 0
                        ? 'Unchanged vs prior period.'
                        : d < 0
                          ? `${Math.abs(Math.round(d))}d faster than prior (stronger onboarding pace).`
                          : `${Math.round(d)}d slower than prior (more time before first sim).`}
                  </p>
                  {typeof row.module_completion_pct === 'number' ? (
                    <p className="mt-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
                      Cohort module completion in that window:{' '}
                      <span className="font-semibold text-foreground">{row.module_completion_pct}%</span>
                    </p>
                  ) : null}
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="avg_days"
            name="Days to first sim"
            stroke={AMBER_STROKE}
            strokeWidth={2.25}
            fill="url(#velocityAreaFill)"
            dot={{ r: 4, fill: AMBER_STROKE, strokeWidth: 0 }}
            activeDot={{ r: 6 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
