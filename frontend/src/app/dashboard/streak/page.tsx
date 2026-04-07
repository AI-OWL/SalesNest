'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { BackButton } from '@/components/navigation/BackButton';
import { api } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';

type WeeklyReport = {
  week_start: string;
  week_end: string;
  total_practice_minutes: number;
  total_sessions: number;
  avg_overall_score: number | null;
  sessions_by_day: Record<string, number>;
  avg_score_by_day: Record<string, number | null>;
  best_skill: string;
  weakest_skill: string;
  sessions_detail: Array<{
    session_id: string;
    started_at: string;
    minutes: number;
    overall_score: number | null;
    scenario_title: string | null;
    status: string;
  }>;
  ai_narrative: {
    summary: string;
    performance_narrative: string;
    time_insight: string;
    skill_spotlight: string;
    one_thing: string;
    encouragement: string;
  };
};

type HeatmapResponse = { cells: Array<{ date: string; minutes: number }> };

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function HeatmapCell({ minutes }: { minutes: number }) {
  const intensity =
    minutes === 0
      ? 'bg-muted/20'
      : minutes < 16
        ? 'bg-red-200 dark:bg-red-950/50'
        : minutes < 31
          ? 'bg-red-400 dark:bg-red-800/60'
          : minutes < 61
            ? 'bg-red-600 dark:bg-red-700/80'
            : 'bg-red-800 dark:bg-red-600';
  return (
    <div
      className={cn('h-3 w-3 rounded-sm', intensity)}
      title={`${minutes} minutes practiced`}
    />
  );
}

export default function DashboardStreakPage() {
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [heatmap, setHeatmap] = useState<HeatmapResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [w, h] = await Promise.all([
        api.get<WeeklyReport>('/api/analytics/weekly-report'),
        api.get<HeatmapResponse>('/api/analytics/practice-heatmap?days=30'),
      ]);
      if (cancelled) return;
      if (w.error) setErr(w.error);
      else if (w.data) setReport(w.data);
      if (!h.error && h.data) setHeatmap(h.data);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const barData = useMemo(() => {
    if (!report) return [];
    return DAYS.map((d) => ({
      day: d.slice(0, 3),
      score: report.avg_score_by_day[d] ?? 0,
      sessions: report.sessions_by_day[d] ?? 0,
    }));
  }, [report]);

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="space-y-8 pb-16">
          <BackButton overrideTo="/home" label="Back" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Your practice week</h1>
            {report && (
              <p className="mt-1 text-sm text-muted-foreground">
                {report.week_start} → {report.week_end}
              </p>
            )}
          </div>

          {err && (
            <p className="text-sm text-destructive" role="alert">
              {err}
            </p>
          )}

          {report && (
            <>
              <div className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-3">
                <div className="text-center sm:text-left">
                  <p className="text-xs font-medium uppercase text-muted-foreground">Practice time</p>
                  <p className="text-xl font-bold tabular-nums text-foreground">
                    {report.total_practice_minutes} min
                  </p>
                </div>
                <div className="text-center sm:text-left">
                  <p className="text-xs font-medium uppercase text-muted-foreground">Sessions</p>
                  <p className="text-xl font-bold tabular-nums text-foreground">
                    {report.total_sessions}
                  </p>
                </div>
                <div className="text-center sm:text-left">
                  <p className="text-xs font-medium uppercase text-muted-foreground">Avg score</p>
                  <p className="text-xl font-bold tabular-nums text-foreground">
                    {report.avg_overall_score != null ? `${report.avg_overall_score}` : '—'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Coach insight
                </p>
                <p className="mt-2 text-sm leading-relaxed text-foreground">
                  {report.ai_narrative.summary}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">{report.ai_narrative.time_insight}</p>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-xl border border-border bg-card p-4">
                  <h2 className="text-sm font-semibold text-foreground">Avg score by day</h2>
                  <div className="mt-4 h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={barData}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                        <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                        <Tooltip
                          contentStyle={{ borderRadius: 8 }}
                          formatter={(v: number) => [`${v}`, 'Avg score']}
                        />
                        <Bar dataKey="score" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card p-4">
                  <h2 className="text-sm font-semibold text-foreground">Sessions per weekday</h2>
                  <div className="mt-4 h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={barData}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                        <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={{ borderRadius: 8 }} />
                        <Bar dataKey="sessions" fill="hsl(var(--muted-foreground) / 0.35)" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-4">
                <h2 className="text-sm font-semibold text-foreground">This week&apos;s calls</h2>
                <ul className="mt-3 space-y-2 text-sm">
                  {report.sessions_detail.slice(0, 12).map((s) => (
                    <li
                      key={s.session_id}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 py-2 last:border-0"
                    >
                      <span className="text-muted-foreground">
                        {new Date(s.started_at).toLocaleString(undefined, {
                          weekday: 'short',
                          hour: 'numeric',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                        {s.scenario_title || 'Practice call'}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {s.overall_score != null ? `${Math.round(s.overall_score)} pts` : '—'} · {s.minutes}m
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 rounded-lg bg-muted/40 p-3 text-sm">
                  <p className="font-medium text-foreground">The one thing</p>
                  <p className="mt-1 text-muted-foreground">{report.ai_narrative.one_thing}</p>
                </div>
              </div>
            </>
          )}

          {heatmap && heatmap.cells.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-4">
              <h2 className="text-sm font-semibold text-foreground">Last 30 days (minutes)</h2>
              <div className="mt-3 flex flex-wrap gap-1">
                {heatmap.cells.map((c) => (
                  <HeatmapCell key={c.date} minutes={c.minutes} />
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Each cell is a day with practice; darker red = more minutes.
              </p>
            </div>
          )}

          <div className="text-center">
            <Link
              href="/training"
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Start practicing →
            </Link>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
