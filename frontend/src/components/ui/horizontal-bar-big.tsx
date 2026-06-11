'use client';

import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';

export type HorizontalBarDatum = { key: string; data: number };

export type HorizontalBarBigMetric = {
  id: string;
  label: string;
  value: string;
  trend: 'up' | 'down';
  delay?: number;
};

export type HorizontalBarBigStat = {
  label: string;
  count: number;
  deltaPct: number;
  comparisonText: string;
  trend: 'up' | 'down';
};

const LINE_STROKE = '#4C86FF';
/** SVG ticks cannot rely on CSS `var()` in all environments — mid read on dark surfaces (~WCAG-friendly vs `--t2`). */
const GRID_STROKE = 'rgba(255, 255, 255, 0.1)';
const AXIS_TICK_FILL = '#b4b4be';

function TrendChip({ trend, pct }: { trend: 'up' | 'down'; pct: number }) {
  const up = trend === 'up';
  const base = up ? 'rgb(232, 64, 69)' : 'rgb(64, 229, 209)';
  const stroke = up ? '#F08083' : '#40E5D1';
  return (
    <div
      className="flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums"
      style={{ backgroundColor: `${base}33`, color: stroke }}
      aria-label={up ? 'Up versus prior period' : 'Down versus prior period'}
    >
      {up ? (
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 20 21" fill="none" aria-hidden>
          <path
            d="M5.50134 9.11119L10.0013 4.66675M10.0013 4.66675L14.5013 9.11119M10.0013 4.66675L10.0013 16.3334"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="square"
          />
        </svg>
      ) : (
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 20 21" fill="none" aria-hidden>
          <path
            d="M14.4987 11.8888L9.99866 16.3333M9.99866 16.3333L5.49866 11.8888M9.99866 16.3333V4.66658"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="square"
          />
        </svg>
      )}
      {pct}%
    </div>
  );
}

function MetricTrendIcon({ trend }: { trend: 'up' | 'down' }) {
  const up = trend === 'up';
  const base = up ? '#E84045' : '#40E5D1';
  const stroke = up ? '#F08083' : '#40E5D1';
  return (
    <svg width="26" height="26" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <rect width="28" height="28" rx="14" fill={base} fillOpacity="0.35" />
      {up ? (
        <path
          d="M9.50134 12.6111L14.0013 8.16663M14.0013 8.16663L18.5013 12.6111M14.0013 8.16663L14.0013 19.8333"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="square"
        />
      ) : (
        <path
          d="M18.4987 15.3889L13.9987 19.8334M13.9987 19.8334L9.49866 15.3889M13.9987 19.8334V8.16671"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="square"
        />
      )}
    </svg>
  );
}

export type HorizontalBarBigProps = {
  className?: string;
  title?: string;
  subtitle?: string;
  /** Controlled range key e.g. `7d` | `30d` | `90d` */
  rangeValue?: string;
  rangeOptions?: { value: string; label: string }[];
  onRangeChange?: (value: string) => void;
  /** When false, hides the header range dropdown (parent owns date selection). */
  showRangeSelector?: boolean;
  chartData: HorizontalBarDatum[];
  statLeft: HorizontalBarBigStat;
  statRight: HorizontalBarBigStat;
  metrics: HorizontalBarBigMetric[];
};

export function HorizontalBarBig({
  className,
  title = 'Program signals',
  subtitle = 'Team average by dimension · connected line for pace across skills',
  rangeValue,
  rangeOptions = [
    { value: '7d', label: 'Last 7 days' },
    { value: '30d', label: 'Last 30 days' },
    { value: '90d', label: 'Last 90 days' },
  ],
  onRangeChange,
  showRangeSelector = true,
  chartData,
  statLeft,
  statRight,
  metrics,
}: HorizontalBarBigProps) {
  const lineData = useMemo(
    () =>
      chartData.map((item) => ({
        label: item.key.length > 11 ? `${item.key.slice(0, 10)}…` : item.key,
        score: typeof item.data === 'number' && !Number.isNaN(item.data) ? item.data : 0,
      })),
    [chartData],
  );

  const tooltipStyle = useMemo(
    () => ({
      background: 'var(--s3, #16161c)',
      border: '1px solid var(--line2, #2a2a32)',
      borderRadius: 8,
      fontSize: 12,
      color: 'var(--t1, #f4f4f5)',
    }),
    [],
  );

  return (
    <div
      className={cn(
        'flex h-full min-h-0 flex-col overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] shadow-none',
        className,
      )}
    >
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-[color:var(--line)] px-3 pb-3 pt-3 sm:px-4">
        <div className="min-w-0">
          <h3 className="text-left text-sm font-semibold tracking-tight text-[color:var(--t1)] sm:text-base">{title}</h3>
          <p className="mt-1 max-w-[48ch] text-[12px] leading-relaxed text-[color:var(--t2)] sm:text-[13px]">{subtitle}</p>
        </div>
        {showRangeSelector ? (
          <>
            <label className="sr-only" htmlFor="horizontal-bar-range">
              Time range
            </label>
            <select
              id="horizontal-bar-range"
              value={rangeValue}
              onChange={(e) => onRangeChange?.(e.target.value)}
              className="h-8 shrink-0 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 text-[11px] font-medium text-[color:var(--t1)] outline-none ring-offset-0 focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
            >
              {rangeOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </>
        ) : null}
      </div>

      <div className="min-h-[176px] w-full flex-1 px-1 pb-1 pt-2 sm:px-2">
        <ResponsiveContainer width="100%" height="100%" minHeight={168}>
          <LineChart data={lineData} margin={{ top: 6, right: 4, left: -6, bottom: 2 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: AXIS_TICK_FILL, fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
              interval={0}
              height={48}
            />
            <YAxis
              domain={[0, 100]}
              tickCount={5}
              width={32}
              tick={{ fontSize: 11, fill: AXIS_TICK_FILL, fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ stroke: '#3f3f48', strokeWidth: 1 }}
              contentStyle={tooltipStyle}
              formatter={(value) => [`${value}%`, 'Avg score']}
              labelFormatter={(label) => String(label)}
            />
            <Line
              type="monotone"
              dataKey="score"
              name="Score"
              stroke={LINE_STROKE}
              strokeWidth={2}
              dot={{ r: 3, fill: LINE_STROKE, strokeWidth: 0 }}
              activeDot={{ r: 5 }}
              connectNulls
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-4 border-t border-[color:var(--line)] px-3 py-4 sm:gap-5 sm:px-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[color:var(--t2)]">{statLeft.label}</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xl font-semibold tabular-nums text-[color:var(--t1)] sm:text-2xl">{statLeft.count}</span>
            <TrendChip trend={statLeft.trend} pct={Math.abs(statLeft.deltaPct)} />
          </div>
          <span className="text-[12px] leading-snug text-[color:var(--t2)]">{statLeft.comparisonText}</span>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[color:var(--t2)]">{statRight.label}</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xl font-semibold tabular-nums text-[color:var(--t1)] sm:text-2xl">{statRight.count}</span>
            <TrendChip trend={statRight.trend} pct={Math.abs(statRight.deltaPct)} />
          </div>
          <span className="text-[12px] leading-snug text-[color:var(--t2)]">{statRight.comparisonText}</span>
        </div>
      </div>

      <div className="shrink-0 divide-y divide-[color:var(--line)] border-t border-[color:var(--line)] px-3 pb-2 font-mono sm:px-4">
        {metrics.map((metric) => (
          <motion.div
            key={metric.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: metric.delay ?? 0 }}
            className="flex w-full items-center gap-2 py-3.5"
          >
            <div className="flex w-1/2 min-w-0 items-center gap-2 text-[12px] font-medium text-[color:var(--t2)] sm:text-[13px]">
              <span className="truncate" title={metric.label}>
                {metric.label}
              </span>
            </div>
            <div className="flex w-1/2 items-center justify-end gap-2">
              <span className="text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">{metric.value}</span>
              <MetricTrendIcon trend={metric.trend} />
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

export default HorizontalBarBig;
