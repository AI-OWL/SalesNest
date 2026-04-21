'use client';

import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HATCH_COMMAND_CHART_WELL_CLASS } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import type { TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';

export type HatchTeamAnalyticsChartsProps = {
  analytics: TeamAnalyticsLite;
};

export function HatchTeamAnalyticsCharts({ analytics }: HatchTeamAnalyticsChartsProps) {
  const completion = analytics?.completion_over_time ?? [];
  const scoreRows = useMemo(
    () =>
      (analytics?.score_distribution ?? []).map((s) => ({
        label: s.label.length > 18 ? `${s.label.slice(0, 16)}…` : s.label,
        count: s.count,
      })),
    [analytics?.score_distribution],
  );

  const completionChart = useMemo(() => {
    if (!completion.length) return [];
    return completion.map((p) => ({
      date: String(p.date).slice(5, 10),
      pct: Math.round(Number(p.completion_pct) || 0),
    }));
  }, [completion]);

  return (
    <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
      <div className={cn(HATCH_COMMAND_CHART_WELL_CLASS)}>
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">Cohort completion</p>
        <p className="mt-0.5 text-xs text-zinc-500">Module progress over the selected window</p>
        <div className="mt-3 h-[180px] w-full min-h-[160px]">
          {completionChart.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={completionChart} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="completionArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e8372a" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#e8372a" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: '#a1a1aa', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  width={32}
                  tick={{ fill: '#a1a1aa', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.[0]) return null;
                    const row = payload[0].payload as { date: string; pct: number };
                    return (
                      <div className="rounded-lg border border-white/[0.1] bg-zinc-900/95 px-3 py-2 text-xs text-zinc-100 shadow-lg backdrop-blur-sm">
                        <p className="font-semibold">{row.pct}% complete</p>
                        <p className="text-zinc-500">{row.date}</p>
                      </div>
                    );
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="pct"
                  stroke="#e8372a"
                  strokeWidth={2}
                  fill="url(#completionArea)"
                  dot={{ r: 3, fill: '#e8372a', strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-center text-xs text-zinc-500">
              Completion points will chart here as learners advance through Hatch modules.
            </div>
          )}
        </div>
      </div>

      <div className={cn(HATCH_COMMAND_CHART_WELL_CLASS)}>
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">Score bands</p>
        <p className="mt-0.5 text-xs text-zinc-500">Where simulations cluster this window</p>
        <div className="mt-3 h-[180px] w-full min-h-[160px]">
          {scoreRows.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={scoreRows}
                margin={{ top: 4, right: 12, left: 4, bottom: 0 }}
                barCategoryGap={10}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" horizontal={false} />
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={88}
                  tick={{ fill: '#a1a1aa', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'hsl(var(--muted))', opacity: 0.1 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.[0]) return null;
                    const row = payload[0].payload as { label: string; count: number };
                    return (
                      <div className="rounded-lg border border-white/[0.1] bg-zinc-900/95 px-3 py-2 text-xs text-zinc-100 shadow-lg backdrop-blur-sm">
                        <p className="font-semibold">{row.label}</p>
                        <p className="text-zinc-500">{row.count} session{row.count === 1 ? '' : 's'}</p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="count" fill="#e8372a" fillOpacity={0.85} radius={[0, 6, 6, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-center text-xs text-zinc-500">
              Score distribution appears after scored simulations in Hatch.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
