'use client';

import {
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { cn } from '@/lib/utils';
import { SuiteQuietEmpty } from './suiteUi';

const PIE_COLORS = [
  'var(--blue)',
  'color-mix(in oklab, var(--blue) 65%, white)',
  'color-mix(in oklab, var(--blue) 40%, #94a3b8)',
  '#34d399',
  '#fbbf24',
  '#f87171',
];

export type PieSlice = { name: string; value: number; color?: string };

export function SuitePieChart({
  data,
  emptyMessage,
  className,
}: {
  data: PieSlice[];
  emptyMessage: string;
  className?: string;
}) {
  const filtered = data.filter((d) => d.value > 0);
  if (!filtered.length) return <SuiteQuietEmpty message={emptyMessage} />;

  const total = filtered.reduce((s, d) => s + d.value, 0);

  return (
    <div className={cn('grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,11rem)] sm:items-center', className)}>
      <div className="h-[200px] min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={filtered}
              dataKey="value"
              nameKey="name"
              innerRadius={52}
              outerRadius={78}
              paddingAngle={2}
              stroke="none"
            >
              {filtered.map((entry, i) => (
                <Cell key={entry.name} fill={entry.color ?? PIE_COLORS[i % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: number, name: string) => [
                `${value} (${total ? Math.round((value / total) * 100) : 0}%)`,
                name,
              ]}
              contentStyle={{
                background: 'var(--surface)',
                border: '1px solid var(--line2)',
                borderRadius: 8,
                fontSize: 12,
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-1.5">
        {filtered.map((d, i) => (
          <li key={d.name} className="flex items-center justify-between gap-2 text-sn-xs">
            <span className="flex min-w-0 items-center gap-2 text-[color:var(--t2)]">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: d.color ?? PIE_COLORS[i % PIE_COLORS.length] }}
              />
              <span className="truncate">{d.name}</span>
            </span>
            <span className="tabular-nums text-[color:var(--t1)]">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type LinePoint = { label: string; value: number };

export function SuiteLineChart({
  data,
  emptyMessage,
  valueSuffix = '',
  className,
}: {
  data: LinePoint[];
  emptyMessage: string;
  valueSuffix?: string;
  className?: string;
}) {
  if (!data.length) return <SuiteQuietEmpty message={emptyMessage} />;

  return (
    <div className={cn('h-[200px] w-full min-w-0', className)}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <XAxis
            dataKey="label"
            tick={{ fill: 'var(--t3)', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fill: 'var(--t3)', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={36}
          />
          <Tooltip
            formatter={(value: number) => [`${value}${valueSuffix}`, '']}
            contentStyle={{
              background: 'var(--surface)',
              border: '1px solid var(--line2)',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="var(--blue)"
            strokeWidth={2.25}
            dot={false}
            activeDot={{ r: 4, fill: 'var(--blue)' }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export type FunnelStage = { key: string; label: string; count: number };

/** Classic trapezoid funnel (not a bar chart). */
export function SuiteFunnelChart({
  stages,
  emptyMessage,
  className,
}: {
  stages: FunnelStage[];
  emptyMessage: string;
  className?: string;
}) {
  const max = stages[0]?.count ?? 0;
  if (!max) return <SuiteQuietEmpty message={emptyMessage} />;

  return (
    <div className={cn('mx-auto flex w-full max-w-lg flex-col items-center gap-1.5', className)}>
      {stages.map((stage, index) => {
        const widthPct = Math.max(28, Math.round((stage.count / max) * 100));
        const next = stages[index + 1];
        const conv =
          next && stage.count > 0
            ? Math.round((next.count / stage.count) * 100)
            : null;

        return (
          <div key={stage.key} className="flex w-full flex-col items-center">
            <div
              className="relative flex h-11 items-center justify-center rounded-md bg-[color:var(--blue)] text-center text-white shadow-sm transition-[width]"
              style={{ width: `${widthPct}%` }}
              title={`${stage.label}: ${stage.count}`}
            >
              <span className="px-2 text-[11px] font-medium leading-tight sm:text-sn-xs">
                {stage.label}
                <span className="ml-1.5 tabular-nums opacity-90">{stage.count}</span>
              </span>
            </div>
            {conv != null ? (
              <span className="my-0.5 text-[10px] tabular-nums text-[color:var(--t3)]">
                {conv}% continue
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
