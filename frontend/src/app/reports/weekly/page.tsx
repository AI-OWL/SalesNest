'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CalendarDays,
  Mic,
  Sparkles,
  BarChart2,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { api } from '@/lib/api/authFetch';
import { Button } from '@/components/ui/button';
import { getTrainingDashboard } from '@/features/training/api';
import { TRAINING_DASHBOARD_STALE_MS } from '@/features/training/dashboardQuery';

const MS_7D = 7 * 24 * 60 * 60 * 1000;
const WEEKLY_REPORT_STALE_MS = TRAINING_DASHBOARD_STALE_MS;

interface SessionRow {
  id?: string;
  status?: string;
  created_at?: string;
  duration_seconds?: number;
  metadata?: { mode?: string; scenario_title?: string };
  persona_name?: string;
}

function startOfWeekMs(): number {
  const d = new Date();
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  return monday.getTime();
}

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

  const { data: sessions, isLoading: loadingSessions, error: sessionsError } = useQuery({
    queryKey: ['weekly-report-sessions'],
    queryFn: async () => {
      const r = await api.get<SessionRow[]>(`/api/training/sessions?limit=120`, { timeoutMs: 45_000 });
      if (r.error || !r.data) throw new Error(r.error || 'Failed to load sessions');
      return r.data;
    },
    staleTime: WEEKLY_REPORT_STALE_MS,
    gcTime: 15 * 60_000,
  });

  const { data: dashboard, isLoading: loadingDash } = useQuery({
    queryKey: ['weekly-report-dashboard'],
    queryFn: () => getTrainingDashboard(),
    staleTime: WEEKLY_REPORT_STALE_MS,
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
  const totalMinutes = useMemo(() => {
    let sec = 0;
    for (const s of weeklySessions) {
      if (typeof s.duration_seconds === 'number') sec += s.duration_seconds;
    }
    return Math.round(sec / 60);
  }, [weeklySessions]);

  const gamification = dashboard?.gamification;
  const avgScore = gamification?.average_score ?? 0;
  const bestScore = gamification?.best_score ?? 0;
  const streak = gamification?.streak_current ?? 0;

  const loading = loadingSessions || loadingDash;

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto p-6 md:p-10 space-y-8">
        <div>
          <Button variant="ghost" size="sm" className="gap-2 mb-4 -ml-2" asChild>
            <Link href="/analytics/skills">
              <ArrowLeft className="w-4 h-4" />
              Back to skills
            </Link>
          </Button>
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Weekly performance snapshot
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                Practice volume and outcomes for the week of{' '}
                {new Date(weekStart).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                })}
                {' — '}
                {new Date(now).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
              </p>
            </div>
          </div>
        </div>

        {loading && (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-emerald-500/40 border-t-emerald-500" />
            <p className="text-sm text-muted-foreground">Loading your week…</p>
          </div>
        )}

        {!loading && sessionsError && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
            <p className="text-sm text-destructive font-medium">Could not load this week&apos;s data.</p>
            <Button variant="outline" className="mt-4" onClick={() => router.refresh()}>
              Retry
            </Button>
          </div>
        )}

        {!loading && !sessionsError && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Mic className="w-3.5 h-3.5" />
                  Sessions this week
                </div>
                <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">
                  {weeklySessions.length}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {completedThisWeek} completed · {Math.max(0, totalMinutes)} min on calls
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Sparkles className="w-3.5 h-3.5" />
                  Streak & scores
                </div>
                <p className="mt-2 text-3xl font-bold tabular-nums text-foreground">{streak} day streak</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Avg score {avgScore || '—'} · Best {bestScore || '—'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-muted/30 p-5">
              <h2 className="text-sm font-bold text-foreground mb-3">This week&apos;s focus</h2>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li className="flex gap-2">
                  <TrendingUp className="w-4 h-4 shrink-0 text-primary mt-0.5" />
                  {weeklySessions.length === 0
                    ? 'No practice yet this week — start a short hub session to build momentum.'
                    : `You logged ${weeklySessions.length} practice ${weeklySessions.length === 1 ? 'session' : 'sessions'}; keep stacking reps for compounding gains.`}
                </li>
                <li className="flex gap-2">
                  <BarChart2 className="w-4 h-4 shrink-0 text-primary mt-0.5" />
                  Open the skills hub for CCS trends and per-skill history.
                </li>
              </ul>
              <div className="flex flex-wrap gap-2 mt-5">
                <Button asChild>
                  <Link href="/training">Start practice</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/analytics/skills" className="gap-1 inline-flex items-center">
                    Skills analytics
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/sessions">All sessions</Link>
                </Button>
              </div>
            </div>

            {weeklySessions.length > 0 && (
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground mb-3">
                  Recent activity
                </h2>
                <ul className="space-y-2">
                  {weeklySessions.slice(0, 8).map((s) => (
                    <li key={String(s.id)}>
                      <Link
                        href={`/sessions/${s.id}`}
                        className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm hover:bg-muted/50 transition-colors"
                      >
                        <span className="text-foreground font-medium truncate pr-2">
                          {s.metadata?.scenario_title || s.persona_name || 'Practice session'}
                        </span>
                        <span className="text-xs text-muted-foreground shrink-0 tabular-nums">
                          {s.created_at
                            ? new Date(s.created_at).toLocaleDateString(undefined, {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                              })
                            : ''}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
