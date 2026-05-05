'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useQuery } from '@tanstack/react-query';
import { authFetch } from '@/lib/api/authFetch';
import { normalizeSessionsPayload } from '@/features/training/fetchTrainingSessionsList';
import { useAuthStore } from '@/store/authStore';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { getProgress, type ModuleSummary } from '@/features/hatch-learning/api';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const BRAND = '#4f8ef7';
const STRONG = '#34d399';
const MID = '#38bdf8';
const LOW = '#fb923c';
const MUTED_BAR = 'rgba(79,142,247,0.28)';
const GRID = 'rgba(255,255,255,0.07)';
const AXIS = '#7c7c8a';

function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-[color:var(--t1)]">{value}</p>
      {sub ? <p className="mt-1 text-[11px] text-[color:var(--t2)]">{sub}</p> : null}
    </div>
  );
}

function sessionScore(row: Record<string, unknown>): number | null {
  const scoreRaw = row.overall_score ?? row.score;
  return typeof scoreRaw === 'number' ? Math.round(scoreRaw) : null;
}

function sessionTimeMs(row: Record<string, unknown>): number | null {
  const dateRaw = String(row.completed_at ?? row.started_at ?? '');
  if (!dateRaw) return null;
  const t = new Date(dateRaw).getTime();
  return Number.isNaN(t) ? null : t;
}

function buildScoreTrend(sessions: Record<string, unknown>[]) {
  const points = sessions
    .map((row) => ({ t: sessionTimeMs(row), score: sessionScore(row) }))
    .filter((p): p is { t: number; score: number } => p.t != null && p.score != null)
    .sort((a, b) => a.t - b.t);
  const last = points.slice(-24);
  return last.map((p, idx) => ({
    idx: idx + 1,
    label:
      new Date(p.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
      (last.length > 12 ? '' : ` · #${idx + 1}`),
    score: p.score,
  }));
}

function buildWeeklyActivity(sessions: Record<string, unknown>[]) {
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const bins = Array.from({ length: 8 }, (_, i) => {
    const end = now - i * WEEK_MS;
    const start = end - WEEK_MS;
    return { start, end, label: new Date(end).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), count: 0 };
  }).reverse();

  for (const row of sessions) {
    const t = sessionTimeMs(row);
    if (t == null) continue;
    for (const b of bins) {
      if (t >= b.start && t < b.end) {
        b.count++;
        break;
      }
    }
  }
  return bins.map((b) => ({ label: b.label, sessions: b.count }));
}

function buildScoreBands(sessions: Record<string, unknown>[]) {
  let strong = 0;
  let mid = 0;
  let low = 0;
  let unscored = 0;
  for (const row of sessions) {
    const sc = sessionScore(row);
    if (sc == null) unscored++;
    else if (sc >= 80) strong++;
    else if (sc >= 60) mid++;
    else low++;
  }
  return [
    { name: 'Strong (80+)', value: strong, fill: STRONG },
    { name: 'On track (60–79)', value: mid, fill: MID },
    { name: 'Needs work (<60)', value: low, fill: LOW },
    { name: 'Unscored', value: unscored, fill: '#6b7280' },
  ].filter((d) => d.value > 0);
}

function moduleProgressRows(modules: ModuleSummary[]) {
  return [...modules]
    .sort((a, b) => a.order_index - b.order_index)
    .map((m) => {
      const pct =
        m.progress_status === 'completed'
          ? 100
          : m.blocks_total > 0
            ? Math.round((m.blocks_completed / m.blocks_total) * 100)
            : 0;
      const short = m.title.length > 32 ? `${m.title.slice(0, 31)}…` : m.title;
      return { name: short, pct };
    });
}

const tooltipStyle = {
  background: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: 8,
  fontSize: 12,
  color: 'hsl(var(--card-foreground))',
} as const;

function ChartCard({
  eyebrow,
  title,
  subtitle,
  children,
  className,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-4 sm:p-5',
        className,
      )}
    >
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[color:var(--blue)]">{eyebrow}</p>
      <p className="mt-1 text-[15px] font-semibold text-[color:var(--t1)]">{title}</p>
      {subtitle ? <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">{subtitle}</p> : null}
      <div className="mt-4 min-h-[200px] flex-1">{children}</div>
    </div>
  );
}

export default function HatchLearnAnalyticsPage() {
  const { user, initialized } = useAuthStore();

  const { data: dash, isPending: dashPending } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: ({ signal }) => getTrainingDashboard(signal),
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: progressResult, isPending: progressPending } = useQuery({
    queryKey: ['hatch-learn-progress', user?.id],
    queryFn: getProgress,
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: allSessions = [], isPending: sessionsPending } = useQuery({
    queryKey: ['analytics-training-sessions', user?.id],
    queryFn: async ({ signal }) => {
      const res = await authFetch<unknown>('/api/training/sessions?limit=120', { signal });
      if (res.error || res.data == null) return [];
      return normalizeSessionsPayload(res.data);
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const g = dash?.gamification;
  const progress = progressResult?.data ?? null;
  const completed = progress?.completed_modules ?? 0;
  const totalMods = progress?.total_modules ?? 0;
  const coursePct =
    typeof progress?.progress_percent === 'number'
      ? Math.round(Math.max(0, Math.min(100, progress.progress_percent)))
      : totalMods > 0
        ? Math.round((completed / totalMods) * 100)
        : 0;

  const recent = Array.isArray(dash?.recent_sessions) ? dash.recent_sessions.slice(0, 8) : [];

  const scoreTrend = useMemo(() => buildScoreTrend(allSessions), [allSessions]);
  const weekly = useMemo(() => buildWeeklyActivity(allSessions), [allSessions]);
  const scoreBands = useMemo(() => buildScoreBands(allSessions), [allSessions]);
  const modBars = useMemo(() => moduleProgressRows(progress?.modules ?? []), [progress?.modules]);

  const xpPct =
    g != null && g.xp_to_next > 0 ? Math.min(100, Math.round((g.xp_in_level / g.xp_to_next) * 100)) : 0;

  const waiting = Boolean(user?.id && initialized) && (dashPending || progressPending);

  if (waiting) {
    return (
      <HatchLearnDashboardShell innerClassName="pb-16">
        <div className="sn-dashboard-readable w-full space-y-6">
          <Skeleton className="h-10 w-72" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-[280px] rounded-2xl" />
            <Skeleton className="h-[280px] rounded-2xl" />
          </div>
        </div>
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell innerClassName="pb-16">
      <div className="sn-dashboard-readable w-full">
        <div className="mb-6 flex flex-wrap items-center gap-2 text-[12px] text-[color:var(--t2)]">
          <Link href="/home" className="font-medium transition-colors hover:text-[color:var(--t1)]">
            Home
          </Link>
          <span className="text-[color:var(--line2)]" aria-hidden>
            /
          </span>
          <Link href="/hatch/learn" className="transition-colors hover:text-[color:var(--t1)]">
            Course
          </Link>
          <span className="text-[color:var(--line2)]" aria-hidden>
            /
          </span>
          <span className="text-[color:var(--t1)]">Analytics</span>
        </div>

        <div className="mb-8 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-6">
          <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">Performance</p>
          <h1 className="text-balance text-[28px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
            Your analytics
          </h1>
          <p className="mt-2 max-w-2xl text-[13px] leading-snug text-[color:var(--t2)]">
            Scores over time, weekly rhythm, how results bucket, and progress across every module — pulled from your
            practice sessions and course enrollment.
          </p>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Course progress"
            value={`${coursePct}%`}
            sub={totalMods ? `${completed} of ${totalMods} modules` : 'No enrollment data'}
          />
          <StatCard label="Practice sessions" value={g?.total_sessions ?? 0} />
          <StatCard
            label="Average score"
            value={g?.average_score != null ? Math.round(g.average_score) : '—'}
            sub={g?.average_score != null ? 'Across scored sessions' : undefined}
          />
          <StatCard label="Best score" value={g?.best_score != null ? Math.round(g.best_score) : '—'} />
        </div>

        <div className="mb-6 grid gap-4 lg:grid-cols-3">
          <StatCard label="Total XP" value={g?.xp_total ?? 0} sub={g != null ? `Level ${g.level}` : undefined} />
          <StatCard
            label="Current streak"
            value={`${g?.streak_current ?? 0} days`}
            sub={`Best: ${g?.streak_longest ?? 0} days`}
          />
          <StatCard label="Leaderboard rank" value={g?.rank != null ? `#${g.rank}` : '—'} />
        </div>

        {g != null && g.xp_to_next > 0 ? (
          <div className="mb-8 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                  Level progress
                </p>
                <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                  <span className="font-semibold text-[color:var(--t1)]">{g.xp_in_level}</span> / {g.xp_to_next} XP to
                  level {g.level + 1}
                </p>
              </div>
              <span className="text-[12px] tabular-nums text-[color:var(--t3)]">{xpPct}%</span>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[color:var(--s2)] ring-1 ring-[color:var(--line2)]">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>
        ) : null}

        <div className="mb-8 grid gap-4 lg:grid-cols-2">
          <ChartCard
            eyebrow="Trend"
            title="Practice scores over time"
            subtitle="Chronological scored sessions — steeper climbs mean faster improvement."
          >
            {sessionsPending ? (
              <Skeleton className="h-[220px] w-full rounded-lg" />
            ) : scoreTrend.length === 0 ? (
              <p className="flex h-[200px] items-center justify-center text-[13px] text-[color:var(--t2)]">
                Complete a scored practice session to see your trend.
              </p>
            ) : (
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={scoreTrend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={BRAND} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={BRAND} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                    <XAxis
                      dataKey="idx"
                      tick={{ fontSize: 10, fill: AXIS }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `#${v}`}
                    />
                    <YAxis domain={[0, 100]} tickCount={6} tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} width={32} />
                    <Tooltip
                      cursor={{ stroke: MUTED_BAR }}
                      contentStyle={tooltipStyle}
                      formatter={(value: number) => [`${value}`, 'Score']}
                      labelFormatter={(_, payload) =>
                        payload?.[0]?.payload?.label ? String(payload[0].payload.label) : ''
                      }
                    />
                    <Area type="monotone" dataKey="score" stroke={BRAND} strokeWidth={2} fill="url(#scoreFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </ChartCard>

          <ChartCard
            eyebrow="Rhythm"
            title="Sessions per week"
            subtitle="Rolling 8 weeks — build consistency before chasing peak scores."
          >
            {sessionsPending ? (
              <Skeleton className="h-[220px] w-full rounded-lg" />
            ) : (
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekly} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 9, fill: AXIS }} axisLine={false} tickLine={false} interval={0} angle={-12} textAnchor="end" height={48} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} width={28} />
                    <Tooltip cursor={{ fill: 'hsl(var(--muted) / 0.35)' }} contentStyle={tooltipStyle} />
                    <Bar dataKey="sessions" fill={BRAND} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </ChartCard>
        </div>

        <div className="mb-8 grid gap-4 lg:grid-cols-2">
          <ChartCard
            eyebrow="Distribution"
            title="How your scores stack"
            subtitle="Share of sessions in each band (includes unscored)."
          >
            {sessionsPending ? (
              <Skeleton className="h-[220px] w-full rounded-lg" />
            ) : scoreBands.length === 0 ? (
              <p className="flex h-[200px] items-center justify-center text-[13px] text-[color:var(--t2)]">
                No session data yet.
              </p>
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={scoreBands}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={2}
                    >
                      {scoreBands.map((entry, index) => (
                        <Cell key={`cell-${entry.name}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Legend wrapperStyle={{ fontSize: 11 }} formatter={(value) => <span className="text-[color:var(--t2)]">{value}</span>} />
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </ChartCard>

          <ChartCard
            eyebrow="Curriculum"
            title="Module completion"
            subtitle="Block progress within each module — finish lines unlock the next milestone."
          >
            {progress?.modules?.length ? (
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={modBars} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID} horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: AXIS }} axisLine={false} tickLine={false} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={108}
                      tick={{ fontSize: 10, fill: AXIS }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip cursor={{ fill: 'hsl(var(--muted) / 0.25)' }} contentStyle={tooltipStyle} formatter={(v: number) => [`${v}%`, 'Progress']} />
                    <Bar dataKey="pct" radius={[0, 4, 4, 0]}>
                      {modBars.map((entry, index) => (
                        <Cell
                          key={`m-${entry.name}`}
                          fill={entry.pct >= 100 ? STRONG : entry.pct >= 40 ? BRAND : MUTED_BAR}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="flex h-[200px] items-center justify-center text-[13px] text-[color:var(--t2)]">
                Enroll in a course to see module breakdown.
              </p>
            )}
          </ChartCard>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line)] px-6 py-4">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
              Recent practice
            </span>
            <Link
              href="/hatch/learn/history"
              className="text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
            >
              Open full history
            </Link>
          </div>
          <div className="divide-y divide-[color:var(--line2)]">
            {recent.length === 0 ? (
              <p className="px-6 py-10 text-center text-[13px] text-[color:var(--t2)]">
                No sessions yet. Start a module from the course.
              </p>
            ) : (
              recent.map((row, idx) => {
                const id = String(row.id ?? idx);
                const title =
                  (typeof row.module_name === 'string' && row.module_name) ||
                  (typeof row.lead_name === 'string' && row.lead_name) ||
                  'Practice session';
                const scoreRaw = row.overall_score ?? row.score;
                const score = typeof scoreRaw === 'number' ? Math.round(scoreRaw) : null;
                const dateRaw = String(row.completed_at ?? row.started_at ?? '');
                const dateLabel = dateRaw
                  ? new Date(dateRaw).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                  : '—';
                return (
                  <div key={id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">{title}</p>
                      <p className="text-[11px] text-[color:var(--t3)]">{dateLabel}</p>
                    </div>
                    <span
                      className={cn(
                        'text-[13px] font-bold tabular-nums',
                        score != null && score >= 80
                          ? 'text-emerald-400'
                          : score != null
                            ? 'text-[color:var(--t1)]'
                            : 'text-[color:var(--t3)]',
                      )}
                    >
                      {score != null ? `${score}` : '—'}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </HatchLearnDashboardShell>
  );
}
