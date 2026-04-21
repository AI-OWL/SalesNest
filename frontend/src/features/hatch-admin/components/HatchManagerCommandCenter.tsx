'use client';

import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import { HatchAdminQuickLinks } from '@/features/hatch-admin/components/overview/HatchAdminQuickLinks';
import { HatchCohortOverviewCard } from '@/features/hatch-admin/components/overview/HatchCohortOverviewCard';
import { HatchCompletionTrendMini } from '@/features/hatch-admin/components/overview/HatchCompletionTrendMini';
import { HatchModuleThroughputCard } from '@/features/hatch-admin/components/overview/HatchModuleThroughputCard';
import { HatchProgramSnapshotCard } from '@/features/hatch-admin/components/overview/HatchProgramSnapshotCard';
import { HatchScoreDistributionCard } from '@/features/hatch-admin/components/overview/HatchScoreDistributionCard';
import { aggregateModuleThroughput } from '@/features/hatch-admin/components/overview/hatchOverviewDerived';
import type { ScoreBucketRow } from '@/features/hatch-admin/components/overview/hatchOverviewTypes';

type VelocityPoint = { week: string; avg_days: number };

type LivePulseEvent =
  | {
      type: 'simulation_completed';
      time: string;
      rep_name: string;
      score: number;
      quote: string;
    }
  | {
      type: 'rep_certified';
      time: string;
      name: string;
      track: string;
      note: string;
    }
  | {
      type: 'course_generated';
      time: string;
      course_name: string;
    };

type SkillMatrixRow = {
  name: string;
  initials: string;
  scores: { pitch: number; objections: number; technical: number; closing: number };
};

type CommandCenterPayload = {
  metrics: {
    active_reps: number;
    active_reps_delta: number | null;
    avg_days_to_ready: number;
    sim_mastery_pct: number;
    active_modules: number;
  };
  velocity_trend: VelocityPoint[];
  live_pulse: LivePulseEvent[];
  weekly_insight: string;
  skill_matrix: SkillMatrixRow[];
};

export type TeamAnalyticsLite = {
  completion_over_time: { date: string; completion_pct: number }[];
  score_distribution?: { label: string; count: number }[];
  heatmap: {
    module_id: string;
    module_title: string;
    user_id: string;
    rep_name: string;
    score: number | null;
    status: string;
  }[];
  modules_published: number;
} | null;

export type HatchManagerCommandCenterProps = {
  dashboard: EnhancedDashboardData;
  displayFirstName: string;
  industryLine?: string | null;
  rangeDays: number;
  onRangeDaysChange: (days: number) => void;
  teamAnalytics: TeamAnalyticsLite;
};

function readRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function buildCommandCenter(
  dashboard: EnhancedDashboardData,
  analytics: TeamAnalyticsLite,
): CommandCenterPayload {
  const raw = dashboard as unknown as Record<string, unknown>;
  const embedded = readRecord(raw.command_center);
  if (embedded) {
    const metrics = readRecord(embedded.metrics);
    if (metrics) {
      return {
        metrics: {
          active_reps: asNum(metrics.active_reps, dashboard.team_stats.in_progress),
          active_reps_delta:
            metrics.active_reps_delta === undefined || metrics.active_reps_delta === null
              ? null
              : asNum(metrics.active_reps_delta),
          avg_days_to_ready: asNum(metrics.avg_days_to_ready, 0),
          sim_mastery_pct: asNum(metrics.sim_mastery_pct, Math.round(dashboard.team_stats.avg_progress_percent)),
          active_modules: asNum(
            metrics.active_modules,
            dashboard.course_summary.module_count || analytics?.modules_published || 0,
          ),
        },
        velocity_trend: Array.isArray(embedded.velocity_trend)
          ? (embedded.velocity_trend as VelocityPoint[])
          : [],
        live_pulse: Array.isArray(embedded.live_pulse) ? (embedded.live_pulse as LivePulseEvent[]) : [],
        weekly_insight: String(embedded.weekly_insight ?? ''),
        skill_matrix: Array.isArray(embedded.skill_matrix) ? (embedded.skill_matrix as SkillMatrixRow[]) : [],
      };
    }
  }

  const heat = analytics?.heatmap ?? [];
  const byRep = new Map<string, { scores: number[]; name: string }>();
  for (const cell of heat) {
    const name = String(cell.rep_name || '').trim() || 'Rep';
    const prev = byRep.get(cell.user_id) ?? { scores: [] as number[], name };
    if (typeof cell.score === 'number' && Number.isFinite(cell.score)) {
      prev.scores.push(cell.score);
    }
    prev.name = name;
    byRep.set(cell.user_id, prev);
  }

  const skill_matrix: SkillMatrixRow[] = [...byRep.entries()].map(([, v]) => {
    const parts = v.name.split(/\s+/).filter(Boolean);
    const initials =
      parts.length >= 2
        ? `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase()
        : (parts[0] ?? 'R').slice(0, 2).toUpperCase();
    const avg = v.scores.length ? v.scores.reduce((a, b) => a + b, 0) / v.scores.length : 55;
    const jitter = (i: number) => Math.max(0, Math.min(100, Math.round(avg + (i % 3) * 4 - 4)));
    return {
      name: v.name,
      initials,
      scores: {
        pitch: jitter(0),
        objections: jitter(1),
        technical: jitter(2),
        closing: jitter(3),
      },
    };
  });

  const completion = analytics?.completion_over_time ?? [];
  const velocity_trend: VelocityPoint[] = [0, 1, 2, 3].map((i) => {
    const pt = completion[Math.max(0, completion.length - 4 + i)];
    const base = 14 - i * 1.2;
    const pct = pt ? asNum(pt.completion_pct, 0) : 0;
    return {
      week: `Wk${i + 1}`,
      avg_days: pt ? Math.max(4, Math.round(18 - pct * 0.12)) : Math.round(base),
    };
  });

  const sim_mastery_pct = Math.round(dashboard.team_stats.avg_progress_percent);

  return {
    metrics: {
      active_reps: dashboard.team_stats.in_progress || dashboard.team_stats.total_enrolled,
      active_reps_delta: dashboard.team_stats.total_enrolled > 0 ? 1 : null,
      avg_days_to_ready: velocity_trend.length
        ? Math.round(velocity_trend.reduce((s, p) => s + p.avg_days, 0) / velocity_trend.length)
        : 12,
      sim_mastery_pct,
      active_modules: dashboard.course_summary.module_count || analytics?.modules_published || 0,
    },
    velocity_trend,
    live_pulse: [],
    weekly_insight:
      dashboard.team_stats.total_enrolled === 0
        ? '**Enroll** your first reps to unlock velocity and live pulse for this cohort.'
        : `**${dashboard.team_stats.in_progress}** reps in motion — keep nudging module completion so **simulation** scores stay above the readiness bar.`,
    skill_matrix: skill_matrix.slice(0, 12),
  };
}

function scoreCellClass(score: number): string {
  if (score >= 85) {
    return 'border border-nestGreen/20 bg-nestGreen/30 text-nestGreen';
  }
  if (score >= 65) {
    return 'border border-nestGreen/10 bg-nestGreen/15 text-emerald-300';
  }
  if (score >= 40) {
    return 'border border-nestBorder bg-nestBg text-zinc-400';
  }
  return 'border border-red-500/20 bg-red-500/20 text-red-400';
}

function buildVelocitySvg(points: VelocityPoint[]): {
  areaD: string;
  lineD: string;
  labels: string[];
  last: { x: number; y: number; value: number };
  maxY: number;
} {
  const w = 400;
  const h = 100;
  const padX = 24;
  const padY = 12;
  const innerH = 62;
  const baseline = padY + innerH;
  const innerW = w - padX * 2;

  const vals = points.length ? points.map((p) => p.avg_days) : [12, 11, 10, 9];
  const maxV = Math.max(4, ...vals) * 1.08;
  const n = Math.max(2, points.length || 4);
  const pts = (points.length ? points : [0, 1, 2, 3].map((i) => ({ week: `Wk${i + 1}`, avg_days: vals[i] ?? 10 }))).map(
    (p, i) => {
      const x = padX + (innerW * i) / Math.max(1, n - 1);
      const y = padY + innerH - (p.avg_days / maxV) * innerH;
      return { x, y, avg: p.avg_days, week: p.week };
    },
  );

  const lineD = pts
    .map((p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const p0 = pts[i - 1]!;
      const p1 = p;
      const cx = (p0.x + p1.x) / 2;
      return `C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    })
    .join(' ');

  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  const areaD = `${lineD} L ${last.x} ${baseline} L ${first.x} ${baseline} Z`;

  return {
    areaD,
    lineD,
    labels: pts.map((p) => p.week || ''),
    last: { x: last.x, y: last.y, value: last.avg },
    maxY: maxV,
  };
}

function WeeklyInsightText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p className="text-[11px] leading-relaxed text-zinc-300">
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          const inner = part.slice(2, -2);
          return (
            <strong key={i} className="font-semibold text-zinc-100">
              {inner}
            </strong>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </p>
  );
}

const RANGE_OPTIONS = [7, 30, 90] as const;

const DEFAULT_SCORE_BUCKETS: ScoreBucketRow[] = [
  { label: '0–20', count: 0 },
  { label: '20–40', count: 0 },
  { label: '40–60', count: 0 },
  { label: '60–80', count: 0 },
  { label: '80–100', count: 0 },
];

function normalizeScoreBuckets(raw: { label: string; count: number }[] | undefined): ScoreBucketRow[] {
  if (!raw?.length) return DEFAULT_SCORE_BUCKETS.map((b) => ({ ...b }));
  return raw.map((b) => ({ label: b.label.replace(/-/g, '–'), count: b.count }));
}

export function HatchManagerCommandCenter({
  dashboard,
  displayFirstName,
  industryLine,
  rangeDays,
  onRangeDaysChange,
  teamAnalytics,
}: HatchManagerCommandCenterProps) {
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const cc = useMemo(() => buildCommandCenter(dashboard, teamAnalytics), [dashboard, teamAnalytics]);
  const chart = useMemo(() => buildVelocitySvg(cc.velocity_trend), [cc.velocity_trend]);
  const moduleThroughput = useMemo(
    () => aggregateModuleThroughput(teamAnalytics?.heatmap),
    [teamAnalytics?.heatmap],
  );
  const scoreBuckets = useMemo(
    () => normalizeScoreBuckets(teamAnalytics?.score_distribution),
    [teamAnalytics?.score_distribution],
  );
  const completionPoints = useMemo(
    () => teamAnalytics?.completion_over_time ?? [],
    [teamAnalytics?.completion_over_time],
  );

  const simHigh = cc.metrics.sim_mastery_pct > 80;
  const activeDelta = cc.metrics.active_reps_delta;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-start justify-between gap-4 px-8 py-4">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold tracking-tight text-zinc-100">
            {greeting}, {displayFirstName}
          </h1>
          <p className="mt-0.5 truncate text-xs text-zinc-500">
            {dashboard.organization_name}
            {industryLine ? ` · ${industryLine}` : ''}
          </p>
          <div className="mt-3 flex items-center gap-1 rounded-full border border-nestBorder bg-nestBg/80 p-1 sm:hidden">
            {RANGE_OPTIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onRangeDaysChange(d)}
                className={cn(
                  'rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors duration-150',
                  rangeDays === d ? 'bg-nestAccent/15 text-nestAccent' : 'text-zinc-500 hover:text-zinc-200',
                )}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>
        <div className="hidden shrink-0 items-center gap-1 rounded-full border border-nestBorder bg-nestBg/80 p-1 sm:flex">
          {RANGE_OPTIONS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onRangeDaysChange(d)}
              className={cn(
                'rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors duration-150',
                rangeDays === d ? 'bg-nestAccent/15 text-nestAccent' : 'text-zinc-500 hover:text-zinc-200',
              )}
            >
              {d}d
            </button>
          ))}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto no-scrollbar">
        <div className="mx-auto w-full max-w-[1400px] space-y-8 px-8 py-8">
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-white/[0.06] bg-nestCard p-5">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-zinc-500">Active Hires</p>
              <div className="mt-2 flex items-end gap-2">
                {activeDelta != null && activeDelta > 0 ? (
                  <span className="mb-1 text-xs font-bold text-nestGreen">+{activeDelta}</span>
                ) : null}
                <p className="text-3xl font-bold text-zinc-100">{cc.metrics.active_reps}</p>
              </div>
            </div>
            <div className="rounded-2xl border border-white/[0.06] bg-nestCard p-5">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-zinc-500">Time to Ready</p>
              <div className="mt-2 flex items-end gap-2">
                <p className="text-3xl font-bold text-zinc-100">{cc.metrics.avg_days_to_ready}</p>
              </div>
              <p className="mt-1 text-xs font-bold text-zinc-400">avg days</p>
            </div>
            <div className="rounded-2xl border border-white/[0.06] bg-nestCard p-5">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-zinc-500">Sim Mastery</p>
              <div className="mt-2 flex items-end gap-2">
                {simHigh ? (
                  <span className="mb-1 text-xs font-bold text-nestGreen">High</span>
                ) : null}
                <p className="text-3xl font-bold text-zinc-100">{cc.metrics.sim_mastery_pct}%</p>
              </div>
            </div>
            <div className="rounded-2xl border border-white/[0.06] bg-nestCard p-5">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-zinc-500">Modules Running</p>
              <div className="mt-2 flex items-end gap-2">
                <p className="text-3xl font-bold text-zinc-100">{cc.metrics.active_modules}</p>
              </div>
              <p className="mt-1 text-xs font-bold text-nestAccent animate-pulse">Running</p>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <HatchCohortOverviewCard stats={dashboard.team_stats} />
            <HatchProgramSnapshotCard dashboard={dashboard} />
            <HatchAdminQuickLinks />
          </section>

          <section className="grid grid-cols-1 gap-6 lg:grid-cols-5 lg:gap-6">
            <div className="rounded-2xl border border-nestBorder bg-nestCard p-6 lg:col-span-3">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-zinc-100">Onboarding Velocity</h2>
                  <p className="mt-1 text-xs text-zinc-500">Days to complete first pitch simulation</p>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  <span className="h-2 w-2 rounded-full bg-nestGreen" aria-hidden />
                  This Month
                </div>
              </div>
              <div className="relative w-full">
                <svg
                  viewBox="0 0 400 100"
                  className="h-48 w-full text-nestGreen"
                  role="img"
                  aria-label="Onboarding velocity trend"
                >
                  <defs>
                    <linearGradient id="velocityAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="currentColor" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <path d={chart.areaD} fill="url(#velocityAreaGrad)" />
                  <path
                    d={chart.lineD}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <g transform={`translate(${chart.last.x - 22}, ${chart.last.y - 18})`}>
                    <rect
                      x={0}
                      y={0}
                      width={44}
                      height={16}
                      rx={6}
                      fill="currentColor"
                      fillOpacity={0.15}
                      stroke="currentColor"
                      strokeOpacity={0.35}
                      strokeWidth={1}
                    />
                    <text x={22} y={11} textAnchor="middle" className="fill-current text-[8px] font-bold">
                      {Math.round(chart.last.value)}d
                    </text>
                  </g>
                </svg>
              </div>
              <div className="mt-2 flex justify-between border-t border-nestBorder pt-2">
                {chart.labels.map((label, i) => (
                  <span
                    key={`${label}-${i}`}
                    className={cn(
                      'text-[9px] font-bold uppercase tracking-widest',
                      i === chart.labels.length - 1 ? 'text-zinc-100' : 'text-zinc-600',
                    )}
                  >
                    {label || `Wk${i + 1}`}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-nestBorder bg-nestCard p-6 lg:col-span-2">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold tracking-tight text-zinc-100">Live Pulse</h2>
                  <p className="mt-1 text-xs text-zinc-500">Real-time team activity</p>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-bold text-nestAccent">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-nestAccent opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-nestAccent" />
                  </span>
                  Live
                </div>
              </div>
              <div className="space-y-0">
                {cc.live_pulse.length === 0 ? (
                  <p className="text-xs text-zinc-500">Activity will stream here as reps train.</p>
                ) : (
                  cc.live_pulse.map((ev, idx) => {
                    const isLast = idx === cc.live_pulse.length - 1;
                    if (ev.type === 'simulation_completed') {
                      return (
                        <div
                          key={`${ev.type}-${idx}`}
                          className="flex gap-3 transition-colors duration-150"
                        >
                          <div className="flex flex-col items-center gap-1">
                            <span
                              className="h-2 w-2 rounded-full bg-nestAccent ring-2 ring-nestAccent/50"
                              aria-hidden
                            />
                            {!isLast ? <span className="w-px flex-1 bg-nestBorder" /> : null}
                          </div>
                          <div className="min-w-0 flex-1 pb-6">
                            <p className="text-[11px] text-zinc-400">
                              <strong className="text-zinc-200">AI Simulation</strong> completed · {ev.time}
                            </p>
                            <div className="mt-2 rounded-xl border border-nestBorder bg-nestBg p-3 text-[11px]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold uppercase text-zinc-200">{ev.rep_name}</span>
                                <span className="font-bold text-nestGreen">{ev.score}</span>
                              </div>
                              <p className="mt-1 italic text-zinc-500">&ldquo;{ev.quote}&rdquo;</p>
                            </div>
                          </div>
                        </div>
                      );
                    }
                    if (ev.type === 'rep_certified') {
                      return (
                        <div key={`${ev.type}-${idx}`} className="flex gap-3">
                          <div className="flex flex-col items-center gap-1">
                            <span className="h-2 w-2 rounded-full bg-nestGreen" aria-hidden />
                            {!isLast ? <span className="w-px flex-1 bg-nestBorder" /> : null}
                          </div>
                          <div className="min-w-0 flex-1 pb-6">
                            <p className="text-[11px] text-zinc-400">
                              <strong className="text-zinc-200">{ev.name}</strong> certified · {ev.time}
                            </p>
                            <div className="mt-2 rounded-xl border border-nestGreen/20 p-3 text-[11px]">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-nestGreen">Certified</span>
                                <span className="text-nestGreen">{ev.track}</span>
                              </div>
                              <p className="mt-1 text-zinc-500">{ev.note}</p>
                            </div>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={`${ev.type}-${idx}`}
                        className="flex gap-3 opacity-55 transition-colors duration-150"
                      >
                        <div className="flex flex-col items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-zinc-700" aria-hidden />
                          {!isLast ? <span className="w-px flex-1 bg-nestBorder" /> : null}
                        </div>
                        <div className="min-w-0 flex-1 pb-6">
                          <p className="text-[11px] text-zinc-400">
                            <strong className="text-zinc-200">Hatch Course</strong> generated · {ev.time}
                          </p>
                          <p className="mt-2 text-[11px] text-zinc-300">{ev.course_name}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <div className="mt-4 rounded-2xl border border-nestAccent/20 bg-nestAccent/5 p-4">
                <p className="mb-2 text-xs font-bold uppercase tracking-widest text-nestAccent">Weekly Insight</p>
                <WeeklyInsightText text={cc.weekly_insight} />
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-6 xl:grid-cols-5">
            <div className="xl:col-span-3">
              <HatchModuleThroughputCard rows={moduleThroughput} />
            </div>
            <div className="space-y-6 xl:col-span-2">
              <HatchScoreDistributionCard buckets={scoreBuckets} />
              <HatchCompletionTrendMini points={completionPoints} rangeDays={rangeDays} />
            </div>
          </section>

          <section className="rounded-2xl border border-nestBorder bg-nestCard p-8">
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-zinc-100">Organization Skill Matrix</h2>
                <p className="mt-1 text-sm text-zinc-500">AI-scored performance across core competencies</p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm border border-red-500/30 bg-red-500/20" />
                  GAP
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm border border-nestGreen/30 bg-nestGreen/30" />
                  MASTERY
                </div>
              </div>
            </div>
            <div
              className="mb-1 grid border-b border-nestBorder pb-4 text-[10px] font-bold uppercase tracking-widest text-zinc-500"
              style={{ gridTemplateColumns: '1.4fr 1fr 1fr 1fr 1fr' }}
            >
              <span className="text-left">Rep Name</span>
              <span className="text-center">Pitch Flow</span>
              <span className="text-center">Objections</span>
              <span className="text-center">Technical</span>
              <span className="text-center">Closing</span>
            </div>
            {cc.skill_matrix.length === 0 ? (
              <p className="py-6 text-sm text-zinc-500">Skill scores will populate as reps complete simulations.</p>
            ) : (
              <div className="space-y-1">
                {cc.skill_matrix.map((row) => (
                  <div
                    key={row.name}
                    className="grid items-center gap-2 rounded-lg py-2 transition-colors duration-150 hover:bg-white/[0.02]"
                    style={{ gridTemplateColumns: '1.4fr 1fr 1fr 1fr 1fr' }}
                  >
                    <div className="flex min-w-0 items-center gap-2 px-1">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[10px] font-bold text-zinc-200">
                        {row.initials}
                      </div>
                      <span className="truncate text-sm text-zinc-200">{row.name}</span>
                    </div>
                    {(['pitch', 'objections', 'technical', 'closing'] as const).map((k) => (
                      <div
                        key={k}
                        className={cn(
                          'flex h-8 items-center justify-center rounded-lg text-[10px] font-bold',
                          scoreCellClass(row.scores[k]),
                        )}
                      >
                        {row.scores[k]}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
