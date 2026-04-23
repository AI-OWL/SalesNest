'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { VelocityPoint } from '@/features/hatch-admin/types/commandCenterTypes';

const SIGNAL = '#2DD4BF';
const INDIGO = '#6366F1';
const GRID = 'rgba(51,65,85,0.35)';
const AXIS = '#64748B';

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

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-white/[0.05] bg-zinc-950/20 p-4 dark:bg-black/20">
        <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Cohort completion</p>
        <p className="mt-1 text-sm font-semibold text-zinc-100">Weekly completion %</p>
        <div className="mt-3 h-[168px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} width={32} />
              <Tooltip
                cursor={{ fill: 'rgba(38,51,71,0.25)' }}
                contentStyle={{
                  background: '#1E293B',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  fontSize: 12,
                  color: '#F8FAFC',
                }}
              />
              <Bar dataKey="pct" fill={SIGNAL} fillOpacity={0.35} stroke={SIGNAL} strokeWidth={1.5} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-white/[0.05] bg-zinc-950/20 p-4 dark:bg-black/20">
        <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">Onboarding pace</p>
        <p className="mt-1 text-sm font-semibold text-zinc-100">Days to first simulation</p>
        <div className="mt-3 h-[168px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={lineData} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} width={32} />
              <Tooltip
                contentStyle={{
                  background: '#1E293B',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  fontSize: 12,
                  color: '#F8FAFC',
                }}
              />
              <Line
                type="monotone"
                dataKey="days"
                name="Days"
                stroke={INDIGO}
                strokeWidth={2}
                dot={{ r: 3, fill: INDIGO, stroke: '#020617', strokeWidth: 1 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
