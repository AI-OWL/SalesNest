'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  BarChart2,
  CalendarDays,
  ChevronRight,
  Clock,
  Flame,
  Mic,
  RefreshCw,
  Sparkles,
  Star,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { api } from '@/lib/api/authFetch';
import { getTrainingDashboard } from '@/features/training/api';
import { TRAINING_DASHBOARD_STALE_MS } from '@/features/training/dashboardQuery';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';

// ── Types ──────────────────────────────────────────────────────────────────

interface SessionRow {
  id?: string;
  status?: string;
  created_at?: string;
  duration_seconds?: number;
  metadata?: { mode?: string; scenario_title?: string };
  persona_name?: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function startOfWeekMs(): number {
  const d = new Date();
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  return monday.getTime();
}

function fmtDate(ms: number, opts: Intl.DateTimeFormatOptions) {
  return new Date(ms).toLocaleDateString(undefined, opts);
}

function fmtDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

// ── Sub-components ─────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  delay = 0,
  suffix,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ElementType;
  delay?: number;
  suffix?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, ease: 'easeOut' }}
      className={cn(ENTERPRISE_SURFACE_PANEL, 'relative overflow-hidden p-5')}
    >
      {/* Top accent */}
      <div className="absolute inset-x-0 top-0 h-[2px] rounded-t-[12px] bg-[color:var(--blue)]" />

      <div className="mb-4 flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[color:var(--t3)]">
          {label}
        </p>
        <span
          className="flex size-7 items-center justify-center rounded-[8px]"
          style={{
            background: 'color-mix(in oklab, var(--blue) 14%, transparent)',
            outline: '1px solid color-mix(in oklab, var(--blue) 28%, transparent)',
          }}
        >
          <Icon className="size-3.5 text-[color:var(--blue)]" />
        </span>
      </div>

      <div className="flex items-end gap-1">
        <p className="text-[28px] font-black leading-none tabular-nums tracking-tight text-[color:var(--t1)]">
          {value}
        </p>
        {suffix && (
          <span className="mb-0.5 text-[13px] font-semibold text-[color:var(--t3)]">{suffix}</span>
        )}
      </div>

      {sub && <p className="mt-2 text-[11px] text-[color:var(--t3)]">{sub}</p>}
    </motion.div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-[color:var(--t3)]">
      {children}
    </p>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function WeeklyReportPage() {
  return (
    <ProtectedRoute>
      <WeeklyReportInner />
    </ProtectedRoute>
  );
}

function WeeklyReportInner() {
  const router = useRouter();
  const weekStart = useMemo(() => startOfWeekMs(), []);
  const now = Date.now();

  const { data: sessions, isLoading: loadingSessions, error: sessionsError, refetch } = useQuery({
    queryKey: ['weekly-report-sessions'],
    queryFn: async () => {
      const r = await api.get<SessionRow[]>(`/api/training/sessions?limit=120`, { timeoutMs: 45_000 });
      if (r.error || !r.data) throw new Error(r.error || 'Failed to load sessions');
      return r.data;
    },
    staleTime: TRAINING_DASHBOARD_STALE_MS,
    gcTime: 15 * 60_000,
  });

  const { data: dashboard, isLoading: loadingDash } = useQuery({
    queryKey: ['weekly-report-dashboard'],
    queryFn: () => getTrainingDashboard(),
    staleTime: TRAINING_DASHBOARD_STALE_MS,
    gcTime: 15 * 60_000,
  });

  const weeklySessions = useMemo(() => {
    if (!sessions) return [];
    return sessions.filter((s) => {
      const t = s.created_at ? new Date(s.created_at).getTime() : 0;
      return t >= weekStart && t <= now;
    });
  }, [sessions, weekStart, now]);

  const completedThisWeek = weeklySessions.filter((s) => String(s.status) === 'completed').length;

  const totalSeconds = useMemo(() => {
    let sec = 0;
    for (const s of weeklySessions) {
      if (typeof s.duration_seconds === 'number') sec += s.duration_seconds;
    }
    return sec;
  }, [weeklySessions]);

  const totalMinutes = Math.round(totalSeconds / 60);

  const gamification = dashboard?.gamification;
  const avgScore = gamification?.average_score ?? 0;
  const bestScore = gamification?.best_score ?? 0;
  const streak = gamification?.streak_current ?? 0;

  const loading = loadingSessions || loadingDash;

  const weekLabel = `${fmtDate(weekStart, { month: 'short', day: 'numeric' })} — ${fmtDate(now, { month: 'short', day: 'numeric', year: 'numeric' })}`;

  return (
    <AppShell enterpriseFrame>
      <div className={cn('flex min-h-0 flex-1 flex-col', ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>

          {/* ── Header ── */}
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[color:var(--line2)] pb-6">
            <div>
              {/* Breadcrumb */}
              <div className="mb-3 flex items-center gap-1.5">
                <Link
                  href="/analytics/skills"
                  className="text-[11px] text-[color:var(--t3)] transition-colors hover:text-[color:var(--t2)]"
                >
                  Skills
                </Link>
                <ChevronRight className="size-3 text-[color:var(--t3)]" />
                <span className="text-[11px] font-medium text-[color:var(--t2)]">Weekly Report</span>
              </div>

              {/* Title row */}
              <div className="flex items-center gap-3">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-[10px]"
                  style={{
                    background: 'color-mix(in oklab, var(--blue) 14%, transparent)',
                    outline: '1px solid color-mix(in oklab, var(--blue) 28%, transparent)',
                  }}
                >
                  <CalendarDays className="size-5 text-[color:var(--blue)]" />
                </span>
                <div>
                  <h1 className="text-[clamp(1.4rem,3vw,1.875rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">
                    Weekly Performance
                  </h1>
                  <p className="mt-0.5 text-[13px] text-[color:var(--t2)]">
                    {weekLabel}
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={() => refetch()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-2 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:border-[color:rgba(255,255,255,0.12)] hover:text-[color:var(--t1)] disabled:opacity-40"
            >
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Refresh
            </button>
          </div>

          {/* ── Loading ── */}
          {loading && (
            <div className="flex flex-col items-center justify-center gap-3 py-20">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)] border-t-[color:var(--blue)]" />
              <p className="text-[13px] text-[color:var(--t3)]">Loading your week…</p>
            </div>
          )}

          {/* ── Error ── */}
          {!loading && sessionsError && (
            <div className={cn(ENTERPRISE_SURFACE_PANEL, 'flex flex-col items-center gap-4 px-8 py-14 text-center')}>
              <p className="text-[14px] font-semibold text-[color:var(--t1)]">Could not load this week&apos;s data</p>
              <p className="text-[13px] text-[color:var(--t2)]">Check your connection and try again.</p>
              <button
                onClick={() => router.refresh()}
                className="inline-flex items-center gap-2 rounded-[8px] bg-[color:var(--blue)] px-5 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
              >
                <RefreshCw className="size-3.5" /> Retry
              </button>
            </div>
          )}

          {/* ── Main content ── */}
          {!loading && !sessionsError && (
            <div className="space-y-8">

              {/* ── KPI strip ── */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatCard
                  label="Sessions"
                  value={weeklySessions.length}
                  sub={`${completedThisWeek} completed`}
                  icon={Mic}
                  delay={0}
                />
                <StatCard
                  label="Time on calls"
                  value={totalMinutes}
                  suffix="min"
                  sub={totalSeconds > 0 ? fmtDuration(totalSeconds) : 'No calls yet'}
                  icon={Clock}
                  delay={0.04}
                />
                <StatCard
                  label="Avg score"
                  value={avgScore || '—'}
                  suffix={avgScore ? '/100' : undefined}
                  sub="across all sessions"
                  icon={BarChart2}
                  delay={0.08}
                />
                <StatCard
                  label="Best score"
                  value={bestScore || '—'}
                  suffix={bestScore ? '/100' : undefined}
                  sub={`${streak} day streak`}
                  icon={Star}
                  delay={0.12}
                />
              </div>

              {/* ── Streak highlight (if active) ── */}
              {streak > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.18 }}
                  className={cn(ENTERPRISE_SURFACE_STATIC, 'relative overflow-hidden p-5')}
                >
                  <div className="absolute inset-y-0 left-0 w-[4px] rounded-l-[12px] bg-[color:var(--blue)]" />
                  <div className="flex items-center gap-4 pl-2">
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-[10px] text-[18px] font-black"
                      style={{
                        background: 'color-mix(in oklab, var(--blue) 12%, transparent)',
                        outline: '1px solid color-mix(in oklab, var(--blue) 28%, transparent)',
                        color: 'var(--blue)',
                      }}
                    >
                      🔥
                    </span>
                    <div>
                      <p className="text-[14px] font-bold text-[color:var(--t1)]">
                        {streak}-day practice streak
                      </p>
                      <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
                        Keep going — consistency compounds your skill growth.
                      </p>
                    </div>
                    <Flame className="ml-auto size-5 shrink-0 text-[color:var(--blue)] opacity-60" />
                  </div>
                </motion.div>
              )}

              {/* ── This week's focus ── */}
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.22 }}
                className={cn(ENTERPRISE_SURFACE_PANEL, 'p-6')}
              >
                <div className="mb-4 flex items-center gap-2">
                  <span
                    className="flex size-6 items-center justify-center rounded-[6px]"
                    style={{
                      background: 'color-mix(in oklab, var(--blue) 14%, transparent)',
                      outline: '1px solid color-mix(in oklab, var(--blue) 26%, transparent)',
                    }}
                  >
                    <Sparkles className="size-3.5 text-[color:var(--blue)]" />
                  </span>
                  <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">
                    This week&apos;s focus
                  </h2>
                </div>

                <ul className="space-y-3">
                  <li className="flex items-start gap-3">
                    <span
                      className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold"
                      style={{
                        background: 'color-mix(in oklab, var(--blue) 14%, transparent)',
                        color: 'var(--blue)',
                      }}
                    >
                      1
                    </span>
                    <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                      {weeklySessions.length === 0
                        ? 'No practice yet this week — start a short session to build momentum.'
                        : `You logged ${weeklySessions.length} practice ${weeklySessions.length === 1 ? 'session' : 'sessions'} this week. Keep stacking reps for compounding gains.`}
                    </p>
                  </li>
                  <li className="flex items-start gap-3">
                    <span
                      className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold"
                      style={{
                        background: 'color-mix(in oklab, var(--blue) 14%, transparent)',
                        color: 'var(--blue)',
                      }}
                    >
                      2
                    </span>
                    <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                      Review your skill radar to identify which axes need the most attention this week.
                    </p>
                  </li>
                  {avgScore > 0 && (
                    <li className="flex items-start gap-3">
                      <span
                        className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold"
                        style={{
                          background: 'color-mix(in oklab, var(--blue) 14%, transparent)',
                          color: 'var(--blue)',
                        }}
                      >
                        3
                      </span>
                      <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                        Your average score is <span className="font-semibold text-[color:var(--t1)]">{avgScore}/100</span>.
                        {avgScore >= 75
                          ? ' Strong performance — aim for consistency.'
                          : avgScore >= 50
                            ? ' Good baseline — focus on objection handling and pacing to push higher.'
                            : ' Focus on fundamentals — empathy and active listening are quickest to improve.'}
                      </p>
                    </li>
                  )}
                </ul>

                {/* CTA row */}
                <div className="mt-5 flex flex-wrap gap-2 border-t border-[color:var(--line2)] pt-5">
                  <Link
                    href="/training"
                    className="inline-flex items-center gap-2 rounded-[8px] px-4 py-2 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                    style={{ background: 'var(--blue)' }}
                  >
                    <Zap className="size-3.5" />
                    Start practice
                  </Link>
                  <Link
                    href="/analytics/skills"
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
                  >
                    <TrendingUp className="size-3.5 text-[color:var(--blue)]" />
                    Skills analytics
                    <ChevronRight className="size-3.5 text-[color:var(--t3)]" />
                  </Link>
                  <Link
                    href="/team"
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
                  >
                    All sessions
                  </Link>
                </div>
              </motion.div>

              {/* ── Recent activity ── */}
              {weeklySessions.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.28 }}
                >
                  <div className="mb-3">
                    <SectionLabel>Recent activity this week</SectionLabel>
                  </div>
                  <div className={cn(ENTERPRISE_SURFACE_PANEL, 'overflow-hidden')}>
                    {weeklySessions.slice(0, 8).map((s, i) => {
                      const title = s.metadata?.scenario_title || s.persona_name || 'Practice session';
                      const dateStr = s.created_at
                        ? new Date(s.created_at).toLocaleDateString(undefined, {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                          })
                        : '';
                      const dur = typeof s.duration_seconds === 'number' && s.duration_seconds > 0
                        ? fmtDuration(s.duration_seconds)
                        : null;
                      const isCompleted = String(s.status) === 'completed';

                      return (
                        <Link
                          key={String(s.id)}
                          href={`/sessions/${s.id}`}
                          className={cn(
                            'group flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-[color:var(--s2)]',
                            i < Math.min(weeklySessions.length, 8) - 1 && 'border-b border-[color:var(--line2)]',
                          )}
                        >
                          {/* Status dot */}
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{
                              background: isCompleted
                                ? 'var(--blue)'
                                : 'color-mix(in oklab, var(--t3) 60%, transparent)',
                            }}
                          />

                          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[color:var(--t1)]">
                            {title}
                          </span>

                          <div className="flex shrink-0 items-center gap-3 text-[11px] text-[color:var(--t3)]">
                            {dur && <span className="tabular-nums">{dur}</span>}
                            {dateStr && <span>{dateStr}</span>}
                            <ArrowUpRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* ── Zero sessions nudge ── */}
              {weeklySessions.length === 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.28 }}
                  className={cn(ENTERPRISE_SURFACE_PANEL, 'flex flex-col items-center px-8 py-14 text-center')}
                >
                  <div
                    className="mb-5 flex size-14 items-center justify-center rounded-[14px]"
                    style={{
                      background: 'color-mix(in oklab, var(--blue) 10%, transparent)',
                      outline: '1px solid color-mix(in oklab, var(--blue) 28%, transparent)',
                    }}
                  >
                    <Mic className="size-7 text-[color:var(--blue)]" />
                  </div>
                  <h3 className="text-[15px] font-bold text-[color:var(--t1)]">No sessions yet this week</h3>
                  <p className="mx-auto mt-2 max-w-xs text-[13px] leading-relaxed text-[color:var(--t2)]">
                    Even one 5-minute practice call moves the needle. Start building your streak today.
                  </p>
                  <Link
                    href="/training"
                    className="mt-6 inline-flex items-center gap-2 rounded-[8px] px-5 py-2.5 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
                    style={{ background: 'var(--blue)' }}
                  >
                    <Zap className="size-4" />
                    Start a session
                  </Link>
                </motion.div>
              )}

            </div>
          )}

        </div>
      </div>
    </AppShell>
  );
}
