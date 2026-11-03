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
import type { ForecastPoint } from '@/lib/analytics/forecastSeries';

type Row = ForecastPoint & { bandBase: number | null; bandSpan: number | null };

function rows(points: ForecastPoint[]): Row[] {
  return points.map((point) => ({
    ...point,
    bandBase: point.low,
    bandSpan: point.low != null && point.high != null ? Math.max(0, point.high - point.low) : null,
  }));
}

function OutlookTooltip({
  active,
  payload,
  unit,
}: {
  active?: boolean;
  payload?: { payload?: Row }[];
  unit: string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const value = row.actual ?? row.forecast;
  if (value == null) return null;
  return (
    <div className="max-w-[min(18rem,calc(100vw-2rem))] rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 shadow-lg">
      <p className="text-sn-xs font-semibold leading-snug text-[color:var(--t2)]">{row.label}</p>
      <p className="mt-1 text-sn-sm font-bold tabular-nums text-[color:var(--t1)]">
        {row.actual != null ? 'Observed' : 'If this pace holds'}: {value}
        {unit}
      </p>
      {row.actual == null && row.low != null && row.high != null ? (
        <p className="mt-0.5 text-sn-xs tabular-nums text-[color:var(--t2)]">
          Range {row.low}
          {unit}–{row.high}
          {unit}
        </p>
      ) : null}
    </div>
  );
}

export function ForecastOutlookChart({
  points,
  unit = '',
  height = 220,
  accent = 'var(--blue)',
  forecast,
}: {
  points: ForecastPoint[];
  unit?: string;
  height?: number;
  /** Stroke and fill for the observed series. */
  accent?: string;
  /** Dashed pace line. Defaults to the observed color. */
  forecast?: string;
}) {
  const forecastColor = forecast ?? accent;
  const gradientId = useId().replace(/:/g, '');
  const actualCount = points.filter((point) => point.actual != null).length;
  if (actualCount < 2) {
    return (
      <p className="px-2 py-8 text-center text-sn-sm leading-relaxed text-[color:var(--t2)]">
        Need two points before a pace line.
      </p>
    );
  }

  return (
    <div className="w-full">
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows(points)} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={accent} stopOpacity={0.38} />
                <stop offset="100%" stopColor={accent} stopOpacity={0.04} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: 'var(--t2)' }}
              axisLine={false}
              tickLine={false}
              minTickGap={16}
              tickFormatter={(value) => {
                const label = String(value ?? '');
                return label.length > 14 ? `${label.slice(0, 12)}…` : label;
              }}
            />
            <YAxis
              tick={{ fontSize: 11, fill: 'var(--t2)' }}
              axisLine={false}
              tickLine={false}
              width={36}
              tickFormatter={(value) => `${value}${unit}`}
            />
            <Tooltip content={<OutlookTooltip unit={unit} />} />
            <Area
              type="monotone"
              dataKey="bandBase"
              stackId="band"
              stroke="none"
              fill="transparent"
              isAnimationActive={false}
              legendType="none"
            />
            <Area
              type="monotone"
              dataKey="bandSpan"
              stackId="band"
              stroke="none"
              fill={accent}
              fillOpacity={0.16}
              isAnimationActive={false}
              legendType="none"
            />
            <Area
              type="monotone"
              dataKey="actual"
              stroke={accent}
              strokeWidth={2.5}
              fill={`url(#${gradientId})`}
              connectNulls={false}
              isAnimationActive={false}
              dot={{ r: 3, fill: accent, strokeWidth: 0 }}
              activeDot={{ r: 5 }}
            />
            <Line
              type="monotone"
              dataKey="forecast"
              stroke={forecastColor}
              strokeWidth={2.5}
              strokeDasharray="6 4"
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-sn-xs text-[color:var(--t2)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full" style={{ background: accent }} />
          Observed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full border-t-2 border-dashed" style={{ borderColor: forecastColor }} />
          If this pace holds
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: accent, opacity: 0.3 }} />
          Recent range
        </span>
      </div>
    </div>
  );
}
