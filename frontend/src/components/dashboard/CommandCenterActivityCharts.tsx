'use client';

import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
import type { VelocityPoint } from '@/features/hatch-admin/types/commandCenterTypes';
import { cn } from '@/lib/utils';

const PRIMARY_BAR = '#4f8ef7';
const INACTIVE_BAR = '#303036';
const GHOST_BAR = 'rgba(79,142,247,0.28)';
const AMBER_LINE = '#d97706';
const INDIGO_REF = '#4f8ef7';
const GRID = 'rgba(255,255,255,0.07)';
const AXIS = '#505058';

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
      <div className={cn(WORKSPACE_CARD_CLASS, 'rounded-2xl p-4 shadow-sm')}>
        <p className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--blue)]">Cohort completion</p>
        <p className="mt-1 text-sm font-semibold text-[color:var(--t1)]">Weekly completion %</p>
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
                stroke="none"
                radius={[4, 4, 0, 0]}
              >
                {barData.map((_, idx) => {
                  const isActive = idx === barData.length - 1;
                  const isGhost = idx === barData.length - 2;
                  return (
                    <Cell
                      // eslint-disable-next-line react/no-array-index-key -- deterministic bar order
                      key={`bar-${idx}`}
                      fill={isActive ? PRIMARY_BAR : isGhost ? GHOST_BAR : INACTIVE_BAR}
                    />
                  );
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className={cn(WORKSPACE_CARD_CLASS, 'rounded-2xl p-4 shadow-sm')}>
        <p className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--blue)]">Onboarding pace</p>
        <p className="mt-1 text-sm font-semibold text-[color:var(--t1)]">Days to first simulation</p>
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
                y={5}
                stroke={INDIGO_REF}
                strokeDasharray="5 4"
                strokeWidth={1}
                label={{ value: 'Target <= 5 days', fill: AXIS, fontSize: 9 }}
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
