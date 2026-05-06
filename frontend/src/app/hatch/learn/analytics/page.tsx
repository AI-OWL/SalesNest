'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Target,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Library,
  Trophy,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { SkillRadar, type SkillRadarData } from '@/components/analytics/SkillRadar';
import { authFetch } from '@/lib/api/authFetch';
import { normalizeSessionsPayload } from '@/features/training/fetchTrainingSessionsList';
import { useAuthStore } from '@/store/authStore';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { getProgress, type ModuleSummary } from '@/features/hatch-learning/api';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { HatchLearnHomeSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { cn } from '@/lib/utils';
import {
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome';
import { ModulesCompletedInteractiveCard } from '@/components/analytics/ModulesCompletedInteractiveCard';
import type { ModulesCompletedPoint } from '@/components/analytics/ModulesCompletedDualLineChart';
import { DashboardAppFooter } from '@/components/dashboard/DashboardAppFooter';
import { Button } from '@/components/ui/button';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const TIMEFRAMES = [
  { id: '7d' as const, label: 'Last 7 days' },
  { id: '30d' as const, label: 'Last 30 days' },
  { id: '90d' as const, label: 'Last 90 days' },
];

type TimeframeId = (typeof TIMEFRAMES)[number]['id'];

const DAY_MS = 86400000;
const KPI_TILE = cn(
  'isolate flex min-h-[152px] min-w-0 flex-col overflow-hidden',
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
  'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
  'transition-[transform,border-color,box-shadow] duration-200',
  'motion-safe:hover:-translate-y-px',
  'hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
);

const SURFACE_PANEL = ENTERPRISE_SURFACE_PANEL;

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

function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Sessions completed in [windowStart, now], grouped into buckets (practice volume vs program benchmark curve). */
function buildPracticeMomentumPoints(
  sessions: Record<string, unknown>[],
  tf: TimeframeId,
): ModulesCompletedPoint[] {
  const now = Date.now();
  const windowMs = tf === '7d' ? 7 * DAY_MS : tf === '30d' ? 30 * DAY_MS : 90 * DAY_MS;
  const windowStart = now - windowMs;

  const inWin = sessions.filter((row) => {
    const t = sessionTimeMs(row);
    return t != null && t >= windowStart && t <= now;
  });

  const evenTarget = Math.max(1, Math.ceil(inWin.length / Math.max(1, tf === '7d' ? 7 : 4)));

  if (tf === '7d') {
    const dayStarts: number[] = [];
    for (let i = 6; i >= 0; i--) {
      dayStarts.push(startOfLocalDay(now - i * DAY_MS));
    }
    return dayStarts.map((start, idx) => {
      const end = idx < 6 ? dayStarts[idx + 1]! : now + 1;
      const count = inWin.filter((row) => {
        const t = sessionTimeMs(row);
        return t != null && t >= start && t < end;
      }).length;
      const label = new Date(start).toLocaleDateString(undefined, { weekday: 'short' });
      return {
        label,
        completed: count,
        benchmark: evenTarget,
        byRep: [{ name: 'You', modules: count }],
      };
    });
  }

  const buckets = 4;
  const bucketMs = windowMs / buckets;
  const out: ModulesCompletedPoint[] = [];
  for (let i = 0; i < buckets; i++) {
    const start = windowStart + i * bucketMs;
    const end = i === buckets - 1 ? now + 1 : windowStart + (i + 1) * bucketMs;
    const count = inWin.filter((row) => {
      const t = sessionTimeMs(row)!;
      return t >= start && t < end;
    }).length;
    const label = new Date(end - 1).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    out.push({
      label,
      completed: count,
      benchmark: evenTarget,
      byRep: [{ name: 'You', modules: count }],
    });
  }
  return out;
}

export default function HatchLearnAnalyticsPage() {
  const { user, initialized } = useAuthStore();
  const [timeframe, setTimeframe] = useState<TimeframeId>('30d');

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

  const { data: skillRadarData, isPending: skillRadarPending } = useQuery({
    queryKey: ['skill-radar', user?.id],
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>('/api/analytics/skill-radar');
      if (r.error || !r.data) return null;
      return r.data;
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

  const momentumPoints = useMemo(
    () => buildPracticeMomentumPoints(allSessions, timeframe),
    [allSessions, timeframe],
  );
  const skillInsights = useMemo(() => {
    const current = skillRadarData?.current;
    if (!current) return null;
    const rows = Object.entries(current)
      .filter(([k, v]) => typeof v === 'number' && !['calls_analyzed', 'computed_at'].includes(k))
      .map(([key, value]) => ({ key, score: Number(value) }))
      .sort((a, b) => b.score - a.score);
    const strengths = rows.slice(0, 3);
    const growth = [...rows].reverse().slice(0, 3).reverse();
    const topTip = skillRadarData?.tips?.[0]?.tip ?? null;
    const fmt = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      strengths: strengths.map((r) => ({ ...r, label: fmt(r.key) })),
      growth: growth.map((r) => ({ ...r, label: fmt(r.key) })),
      topTip,
    };
  }, [skillRadarData]);

  const waiting = Boolean(user?.id && initialized) && (dashPending || progressPending);

  if (waiting) {
    return (
      <ProtectedRoute>
        <AppShell>
          <HatchLearnDashboardShell innerClassName="py-6">
            <HatchLearnHomeSkeleton />
          </HatchLearnDashboardShell>
        </AppShell>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
          <div className="sn-dashboard-readable w-full space-y-9">
          <header className="flex flex-col gap-6 border-b border-[color:var(--line2)] pb-8 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--t2)]">
                Course & practice
              </p>
              <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                Your learning analytics
              </h1>
              <p className="max-w-xl text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
                Personal view of curriculum progress, AI practice rhythm, and score trends.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href="/hatch/learn"
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-semibold text-[color:var(--t1)]',
                    'transition-colors duration-200 hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                  )}
                >
                  <GraduationCap className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                  Course overview
                  <ChevronRight className="size-3.5 text-[color:var(--t3)]" aria-hidden />
                </Link>
                <Link
                  href="/hatch/learn/leaderboard"
                  className="inline-flex h-9 items-center rounded-[10px] px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors duration-200 hover:bg-white/[0.05] hover:text-[color:var(--t1)]"
                >
                  Leaderboard
                </Link>
                <Link
                  href="/hatch/learn/history"
                  className="inline-flex h-9 items-center rounded-[10px] px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors duration-200 hover:bg-white/[0.05] hover:text-[color:var(--t1)]"
                >
                  History
                </Link>
              </div>
            </div>
            <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 w-full min-w-[168px] justify-between rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[13px] font-medium text-[color:var(--t1)] shadow-none hover:bg-[color:color-mix(in_oklab,var(--s3)_50%,var(--s2)_50%)] sm:w-[188px]"
                    aria-label="Timeframe"
                  >
                    <span className="truncate">
                      {TIMEFRAMES.find((t) => t.id === timeframe)?.label ?? 'Timeframe'}
                    </span>
                    <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[188px]">
                  <DropdownMenuRadioGroup
                    value={timeframe}
                    onValueChange={(v) => setTimeframe(v as TimeframeId)}
                  >
                    {TIMEFRAMES.map((t) => (
                      <DropdownMenuRadioItem
                        key={t.id}
                        value={t.id}
                        className="data-[state=checked]:bg-[color:var(--blue)]/14 data-[state=checked]:text-[color:var(--blue)]"
                      >
                        {t.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          <section aria-label="Summary metrics">
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
              {[
                {
                  name: 'Course progress',
                  value: `${coursePct}%`,
                  change: totalMods ? `${completed}/${totalMods} modules` : 'Not enrolled',
                  deltaClass: 'text-[color:var(--t2)]',
                  href: '/hatch/learn',
                  cta: 'Continue course',
                  Icon: Library,
                  iconShell: 'bg-violet-500/10 text-violet-200 ring-1 ring-inset ring-violet-500/25',
                },
                {
                  name: 'Practice sessions',
                  value: String(g?.total_sessions ?? 0),
                  change: `${allSessions.length} loaded`,
                  deltaClass: 'text-[color:var(--t3)]',
                  href: '/training',
                  cta: 'Practice hub',
                  Icon: Activity,
                  iconShell: 'bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20',
                },
                {
                  name: 'Avg rubric score',
                  value: g?.average_score != null ? String(Math.round(g.average_score)) : '—',
                  change: g?.average_score != null ? 'Across scored sessions' : 'No scores yet',
                  deltaClass: 'text-[color:var(--t2)]',
                  href: '/hatch/learn/history',
                  cta: 'Review runs',
                  Icon: Award,
                  iconShell: 'bg-white/[0.06] text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]',
                },
                {
                  name: 'Rank & streak',
                  value: g?.rank != null ? `#${g.rank}` : '—',
                  change: `${g?.streak_current ?? 0}d streak · best ${g?.streak_longest ?? 0}`,
                  deltaClass: 'text-[color:var(--t2)]',
                  href: '/hatch/learn/leaderboard',
                  cta: 'Leaderboard',
                  Icon: Trophy,
                  iconShell: 'bg-orange-500/10 text-orange-200 ring-1 ring-inset ring-orange-400/25',
                },
              ].map((item) => {
                const Icon = item.Icon;
                return (
                  <article key={item.name} className={KPI_TILE}>
                    <div className="flex flex-1 flex-col justify-between gap-3 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <dt className="min-w-0 flex-1 text-[13px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">
                          {item.name}
                        </dt>
                        <div
                          className={cn(
                            'flex size-9 shrink-0 items-center justify-center rounded-xl',
                            item.iconShell,
                          )}
                          aria-hidden
                        >
                          <Icon className="size-[18px]" strokeWidth={2} />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <dd className="text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-[1.05] tracking-[-0.045em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
                          {item.value}
                        </dd>
                        <span
                          className={cn(
                            'inline-flex shrink-0 items-center rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold tabular-nums ring-1 ring-inset ring-[color:var(--line2)]',
                            item.deltaClass,
                          )}
                        >
                          {item.change}
                        </span>
                      </div>
                    </div>
                    <div className="border-t border-[color:color-mix(in_oklab,white_10%,transparent)]">
                      <Link
                        href={item.href}
                        className="flex items-center justify-end px-5 py-3 text-[13px] font-medium text-[color:var(--blue)] transition-colors duration-200 hover:bg-white/[0.04]"
                      >
                        {item.cta} →
                      </Link>
                    </div>
                  </article>
                );
              })}
            </dl>
          </section>

          <section aria-label="Skill radar and analysis">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className={cn(SURFACE_PANEL, 'px-5 pb-5 pt-6 sm:px-6')}>
                <div className="mb-4 space-y-1">
                  <h2 className="text-[15px] font-semibold leading-tight text-[color:var(--t1)]">Skill radar</h2>
                  <p className="text-[12px] text-[color:var(--t2)]">
                    Current communication profile based on recent scored sessions.
                  </p>
                </div>
                <SkillRadar data={skillRadarData ?? undefined} loading={skillRadarPending} compact />
              </div>

              <div className={cn(SURFACE_PANEL, 'px-5 pb-5 pt-6 sm:px-6')}>
                <div className="mb-4 space-y-1">
                  <h2 className="text-[15px] font-semibold leading-tight text-[color:var(--t1)]">Skill analysis</h2>
                  <p className="text-[12px] text-[color:var(--t2)]">
                    Strengths, growth areas, and your next coaching focus.
                  </p>
                </div>

                {skillInsights ? (
                  <div className="space-y-4">
                    <div>
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                        Top strengths
                      </p>
                      <ul className="space-y-1.5">
                        {skillInsights.strengths.map((s) => (
                          <li key={`str-${s.key}`} className="flex items-center justify-between rounded-lg bg-[color:var(--s2)] px-3 py-2">
                            <span className="text-[12px] text-[color:var(--t1)]">{s.label}</span>
                            <span className="text-[12px] font-semibold tabular-nums text-[color:var(--blue)]">{s.score}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                        Growth areas
                      </p>
                      <ul className="space-y-1.5">
                        {skillInsights.growth.map((s) => (
                          <li key={`gro-${s.key}`} className="flex items-center justify-between rounded-lg bg-[color:var(--s2)] px-3 py-2">
                            <span className="text-[12px] text-[color:var(--t1)]">{s.label}</span>
                            <span className="text-[12px] font-semibold tabular-nums text-amber-300">{s.score}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {skillInsights.topTip ? (
                      <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5">
                        <div className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[color:var(--blue)]">
                          <Target className="size-3.5" />
                          Suggested focus
                        </div>
                        <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">{skillInsights.topTip}</p>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="py-10 text-center text-[12px] text-[color:var(--t3)]">
                    Complete a few scored sessions to unlock skill analysis.
                  </p>
                )}
              </div>
            </div>
          </section>

          <section aria-label="Practice momentum">
            <ModulesCompletedInteractiveCard
              surfaceClassName={SURFACE_PANEL}
              title="Practice momentum"
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              timeframeSubtitle={`Sessions logged in ${TIMEFRAMES.find((t) => t.id === timeframe)?.label.toLowerCase() ?? 'this period'}, compared to an even baseline.`}
              points={momentumPoints}
              primaryLabel="Your sessions"
              secondaryLabel="Even baseline"
              helperText="Hover a bucket for counts — taller stacks mean busier practice weeks."
            />
          </section>

          

          <div className="overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] shadow-[0_2px_12px_rgba(0,0,0,0.22)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line)] px-6 py-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                Recent practice
              </span>
              <Link
                href="/hatch/learn/history"
                className="text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
              >
                Full history
              </Link>
            </div>
            <div className="divide-y divide-[color:var(--line2)]">
              {recent.length === 0 ? (
                <p className="px-6 py-10 text-center text-[13px] text-[color:var(--t2)]">
                  No sessions yet. Start a module from the course map.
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

            <DashboardAppFooter className="border-[color:var(--line2)] !bg-transparent px-0" />
          </div>
        </HatchLearnDashboardShell>
      </AppShell>
    </ProtectedRoute>
  );
}
