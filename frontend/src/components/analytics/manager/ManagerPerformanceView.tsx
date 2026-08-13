'use client';

import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import type { HatchRepProgressRow, HatchTeamHeatmapCell } from '@/features/hatch-admin/api';
import { buildManagerBrief } from '@/lib/analytics/buildManagerBrief';
import { cn } from '@/lib/utils';

const CHART_TIP = {
  background: 'var(--s1)',
  border: '1px solid var(--line2)',
  borderRadius: 12,
  color: 'var(--t1)',
};

type Props = {
  reps: HatchRepProgressRow[];
  heatmap: HatchTeamHeatmapCell[];
  completion: { date: string; completion_pct: number }[];
  onOpenRep: (userId: string) => void;
};

export function ManagerPerformanceView({ reps, heatmap, completion, onOpenRep }: Props) {
  const brief = useMemo(() => buildManagerBrief(reps, heatmap), [reps, heatmap]);

  const trend = useMemo(
    () =>
      completion.map((row) => ({
        label: String(row.date).slice(5),
        completion: Math.round(row.completion_pct),
      })),
    [completion],
  );

  const skillBars = useMemo(() => {
    const leak = brief.skillLeak;
    if (!leak) return [];
    const seen = new Map<string, number>();
    for (const bar of [leak.strongest, leak.ok, leak.weakest]) {
      seen.set(bar.name, bar.score);
    }
    return [...seen.entries()].map(([name, score]) => ({ name, score }));
  }, [brief.skillLeak]);

  const qualityRows = useMemo(() => {
    return [...reps]
      .filter((r) => (r.avg_score ?? 0) > 0)
      .sort((a, b) => (a.avg_score ?? 0) - (b.avg_score ?? 0))
      .slice(0, 12)
      .map((r) => ({
        userId: r.user_id,
        name: r.full_name?.trim() || r.email?.split('@')[0] || 'Rep',
        score: Math.round(r.avg_score ?? 0),
      }));
  }, [reps]);

  const idleCertified = useMemo(
    () =>
      reps.filter((r) => {
        const graduated =
          (r.enrollment_status || '').toLowerCase() === 'graduated' || Boolean(r.graduated_at);
        if (!graduated) return false;
        if (!r.last_active_at) return true;
        return (Date.now() - new Date(r.last_active_at).getTime()) / 86_400_000 >= 7;
      }),
    [reps],
  );

  return (
    <div className="mt-8 space-y-8">
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6 lg:p-8')}>
        <h2 className="text-[20px] font-semibold tracking-[-0.04em] text-[color:var(--t1)]">
          Team completion trend
        </h2>
        <p className="mt-1 text-[14px] text-[color:var(--t2)]">
          Use this as context only — standup tiles tell you who is on fire.
        </p>
        <div className="mt-6 h-[380px]">
          {trend.length === 0 ? (
            <div className="flex h-full items-center justify-center text-[14px] text-[color:var(--t3)]">
              No trend in this date range
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                <defs>
                  <linearGradient id="mgrTeamFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.32} />
                    <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--t3)', fontSize: 12 }} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: 'var(--t3)', fontSize: 12 }} tickLine={false} axisLine={false} width={36} />
                <Tooltip contentStyle={CHART_TIP} />
                <Area
                  type="monotone"
                  dataKey="completion"
                  stroke="var(--blue)"
                  strokeWidth={3}
                  fill="url(#mgrTeamFill)"
                  animationDuration={800}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6 lg:p-8')}>
          <h2 className="text-[20px] font-semibold tracking-[-0.04em] text-[color:var(--t1)]">
            Skill mix this range
          </h2>
          <p className="mt-1 text-[14px] text-[color:var(--t2)]">
            {brief.skillLeak?.sentence ?? 'Not enough scored work to name a leak.'}
          </p>
          <div className="mt-6 h-[360px]">
            {skillBars.length === 0 ? (
              <div className="flex h-full items-center justify-center text-[14px] text-[color:var(--t3)]">
                Run mocks to populate skills
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={skillBars} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 8 }}>
                  <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fill: 'var(--t3)', fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={140}
                    tick={{ fill: 'var(--t1)', fontSize: 13 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip cursor={false} contentStyle={CHART_TIP} />
                  <Bar dataKey="score" radius={[0, 8, 8, 0]} animationDuration={700} maxBarSize={22}>
                    {skillBars.map((row) => (
                      <Cell
                        key={row.name}
                        fill={
                          row.score < 55 ? '#ef4444' : row.score < 70 ? '#f59e0b' : '#22c55e'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6 lg:p-8')}>
          <h2 className="text-[20px] font-semibold tracking-[-0.04em] text-[color:var(--t1)]">
            Lowest scored reps
          </h2>
          <p className="mt-1 text-[14px] text-[color:var(--t2)]">
            Click a bar to open their readiness page.
          </p>
          <div className="mt-6 h-[360px]">
            {qualityRows.length === 0 ? (
              <div className="flex h-full items-center justify-center text-[14px] text-[color:var(--t3)]">
                No scored reps in this range
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={qualityRows} margin={{ top: 8, right: 12, left: 0, bottom: 48 }}>
                  <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="name"
                    interval={0}
                    angle={-28}
                    textAnchor="end"
                    height={60}
                    tick={{ fill: 'var(--t3)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis domain={[0, 100]} tick={{ fill: 'var(--t3)', fontSize: 12 }} tickLine={false} axisLine={false} width={32} />
                  <Tooltip contentStyle={CHART_TIP} />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="var(--blue)"
                    strokeWidth={3}
                    dot={{ r: 5, fill: 'var(--blue)' }}
                    activeDot={{ r: 7 }}
                    animationDuration={750}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {qualityRows.length > 0 ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {qualityRows.slice(0, 6).map((row) => (
            <li key={row.userId}>
              <button
                type="button"
                onClick={() => onOpenRep(row.userId)}
                className="w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-3 text-left hover:border-[color:var(--blue)]"
              >
                <span className="block truncate text-[13px] font-semibold text-[color:var(--t1)]">
                  {row.name}
                </span>
                <span
                  className={cn(
                    'mt-1 block text-[18px] font-bold tabular-nums',
                    row.score < 55 ? 'text-red-400' : row.score < 70 ? 'text-amber-400' : 'text-emerald-400',
                  )}
                >
                  {row.score}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6 lg:p-8')}>
          <h2 className="text-[20px] font-semibold tracking-[-0.04em] text-[color:var(--t1)]">
            Courses people are lacking
          </h2>
          {brief.lackingCourses.length === 0 ? (
            <p className="mt-6 text-[14px] text-[color:var(--t2)]">Nobody is behind on a module.</p>
          ) : (
            <ul className="mt-5 space-y-3">
              {brief.lackingCourses.map((c, i) => (
                <li key={c.moduleTitle}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <span className="font-medium text-[color:var(--t1)]">{c.moduleTitle}</span>
                    <span className="text-[13px] tabular-nums text-[color:var(--t2)]">
                      {c.behindCount} behind
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-[color:var(--s2)]">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, 20 + c.behindCount * 12)}%` }}
                      transition={{ delay: i * 0.05, duration: 0.55 }}
                      className="h-full rounded-full bg-red-500"
                    />
                  </div>
                  <p className="mt-1.5 text-[12px] text-[color:var(--t3)]">
                    {c.people.map((p) => p.name).join(', ')}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6 lg:p-8')}>
          <h2 className="text-[20px] font-semibold tracking-[-0.04em] text-[color:var(--t1)]">
            Certified but idle
          </h2>
          <p className="mt-1 text-[14px] text-[color:var(--t2)]">
            Silent killer — certified and not practicing this week.
          </p>
          {idleCertified.length === 0 ? (
            <p className="mt-8 text-[14px] text-emerald-400">Every certified rep practiced recently.</p>
          ) : (
            <ul className="mt-5 divide-y divide-[color:var(--line2)]">
              {idleCertified.map((r) => (
                <li key={r.user_id}>
                  <button
                    type="button"
                    onClick={() => onOpenRep(r.user_id)}
                    className="flex w-full items-center justify-between py-3 text-left hover:opacity-90"
                  >
                    <span className="font-semibold text-[color:var(--t1)]">
                      {r.full_name?.trim() || r.email?.split('@')[0]}
                    </span>
                    <span className="text-[13px] text-[color:var(--t2)]">
                      {r.last_active_at
                        ? `Last ${new Date(r.last_active_at).toLocaleDateString()}`
                        : 'Never active'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
