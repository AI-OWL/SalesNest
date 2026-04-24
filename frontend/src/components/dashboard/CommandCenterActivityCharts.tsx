'use client';

import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { VelocityPoint } from '@/features/hatch-admin/types/commandCenterTypes';

const PRIMARY_BAR = '#4f46e5';
const AMBER_LINE = '#d97706';
const INDIGO_REF = '#4f46e5';
const GRID = 'rgba(148, 163, 184, 0.35)';
const AXIS = '#9ca3af';

type CompletionRow = { date: string; completion_pct: number };

function shortDate(d: string) {
  const s = String(d).slice(0, 10);
  return s.length >= 10 ? `${s.slice(5, 7)}/${s.slice(8, 10)}` : s.slice(0, 8);
}

export function CommandCenterActivityCharts({
  completion,
  velocity,
}: {
  completion: CompletionRow[];
  velocity: VelocityPoint[];
}) {
  const barData =
    completion.length > 0
      ? completion.map((c) => ({
          label: shortDate(c.date),
          pct: Math.round(c.completion_pct),
        }))
      : [0, 1, 2, 3].map((i) => ({ label: `W${i + 1}`, pct: 0 }));

  const lineSrc = velocity.length > 0 ? velocity : [0, 1, 2, 3].map((i) => ({ week: `Week ${i + 1}`, avg_days: 10 - i }));
  const lineData = lineSrc.map((p, i) => ({
    label: (p.week && p.week.length > 0 ? p.week : `P${i + 1}`).slice(0, 12),
    days: Math.round(p.avg_days),
  }));

  const yMax = useMemo(() => {
    const m = Math.max(4, ...lineData.map((d) => d.days), 7);
    return Math.ceil(m * 1.15);
  }, [lineData]);

  const tooltipStyle = {
    background: 'hsl(var(--card))',
    border: '1px solid hsl(var(--border))',
    borderRadius: 8,
    fontSize: 12,
    color: 'hsl(var(--card-foreground))',
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Cohort completion</p>
        <p className="mt-1 text-sm font-semibold text-foreground">Weekly completion %</p>
        <div className="mt-3 h-[168px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tickCount={5} tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} width={36} />
              <Tooltip cursor={{ fill: 'hsl(var(--muted) / 0.45)' }} contentStyle={tooltipStyle} />
              <Bar
                dataKey="pct"
                fill={PRIMARY_BAR}
                fillOpacity={0.35}
                stroke={PRIMARY_BAR}
                strokeWidth={1.5}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Onboarding pace</p>
        <p className="mt-1 text-sm font-semibold text-foreground">Days to first simulation</p>
        <div className="mt-3 h-[168px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={lineData} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} />
              <YAxis
                domain={[0, yMax]}
                tickCount={5}
                allowDecimals={false}
                tickFormatter={(v) => `${v}d`}
                tick={{ fontSize: 10, fill: AXIS }}
                axisLine={false}
                tickLine={false}
                width={36}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <ReferenceLine
                y={7}
                stroke={INDIGO_REF}
                strokeDasharray="5 4"
                strokeWidth={1}
                label={{ value: '7d target', fill: AXIS, fontSize: 9 }}
              />
              <Line
                type="monotone"
                dataKey="days"
                name="Days"
                stroke={AMBER_LINE}
                strokeWidth={2}
                dot={{ r: 4, fill: AMBER_LINE, strokeWidth: 0 }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
