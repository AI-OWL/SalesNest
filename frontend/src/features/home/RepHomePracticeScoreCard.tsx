'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, CartesianGrid, Cell, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, TrendingDown, TrendingUp } from 'lucide-react';
import { fetchTrainingSessionsList } from '@/features/training/fetchTrainingSessionsList';
import { AnalyticsNumberBreakdown } from '@/components/analytics/AnalyticsNumberBreakdown';
import { buildPracticeHistoryKpiPanels } from '@/features/training/practiceHistoryKpiPanels';
import {
  REP_CARD_INTERACTIVE,
  REP_CARD_SURFACE,
  RepCardFooter,
  RepCardHeader,
  RepCardLink,
} from '@/features/home/RepOverviewCardShell';
import { cn } from '@/lib/utils';

const CHART_POINTS = 20;

export const REP_HOME_SESSIONS_QUERY_KEY = ['rep-home', 'practice-sessions'] as const;

export function sessionScore(row: Record<string, unknown>): number | null {
  const v = row.overall_score ?? row.score;
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v);
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return null;
}

export function sessionDateMs(row: Record<string, unknown>): number | null {
  const raw = row.completed_at ?? row.created_at ?? row.started_at;
  if (typeof raw !== 'string') return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function sessionTitle(row: Record<string, unknown>): string {
  for (const key of ['module_name', 'scenario_title', 'title', 'lead_display_name', 'persona_name']) {
    const v = row[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return 'Practice session';
}

function scoreBand(score: number): { label: string; className: string } {
  if (score >= 80) return { label: 'Strong', className: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' };
  if (score >= 60) return { label: 'Developing', className: 'bg-amber-500/12 text-amber-700 dark:text-amber-300' };
  return { label: 'Needs work', className: 'bg-rose-500/12 text-rose-700 dark:text-rose-300' };
}

type ChartPoint = { idx: number; score: number; roll: number; date: string; title: string };

function barColor(score: number): string {
  if (score >= 80) return 'rgb(16 185 129)';
  if (score >= 60) return 'rgb(245 158 11)';
  return 'rgb(244 63 94)';
}

function ScoreTooltip({ active, payload }: { active?: boolean; payload?: { payload?: ChartPoint }[] }) {
  const p = active ? payload?.[0]?.payload : undefined;
  if (!p) return null;
  return (
    <div className="max-w-[14rem] rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-lg dark:bg-[color:var(--s3)]">
      <p className="truncate text-sn-xs font-medium text-[color:var(--t2)]">
        {p.date} · {p.title}
      </p>
      <p className="mt-0.5 text-sn-sm font-bold tabular-nums text-[color:var(--t1)]">{p.score}/100</p>
      <p className="text-[11px] tabular-nums text-[color:var(--blue)]">5 session avg {p.roll}</p>
    </div>
  );
}

/** Score trend for the rep overview; opens the score breakdown drawer. */
export function RepHomePracticeScoreCard({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const { data: sessions = [], isLoading } = useQuery({
    queryKey: REP_HOME_SESSIONS_QUERY_KEY,
    queryFn: ({ signal }) => fetchTrainingSessionsList(signal),
    staleTime: 60_000,
  });

  const { avg, count, best, points, delta } = useMemo(() => {
    const scored = sessions
      .map((row) => ({ row, score: sessionScore(row), ms: sessionDateMs(row) ?? 0 }))
      .filter((r): r is { row: Record<string, unknown>; score: number; ms: number } => r.score != null)
      .sort((a, b) => a.ms - b.ms);
    if (!scored.length) {
      return { avg: null as number | null, count: 0, best: null as number | null, points: [] as ChartPoint[], delta: null as number | null };
    }
    const scores = scored.map((r) => r.score);
    const mean = (xs: number[]) => xs.reduce((s, n) => s + n, 0) / xs.length;
    const recent = scores.slice(-5);
    const prior = scores.slice(-10, -5);
    return {
      avg: Math.round(mean(scores)),
      count: scores.length,
      best: Math.max(...scores),
      points: scored.slice(-CHART_POINTS).map((r, i, arr) => ({
        idx: i + 1,
        score: r.score,
        roll: Math.round(mean(arr.slice(Math.max(0, i - 4), i + 1).map((x) => x.score))),
        date: r.ms ? new Date(r.ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '',
        title: sessionTitle(r.row),
      })),
      delta: prior.length ? Math.round(mean(recent) - mean(prior)) : null,
    };
  }, [sessions]);

  const panel = useMemo(() => {
    const rows = sessions.map((row, i) => {
      const dateMs = sessionDateMs(row);
      return {
        id: String(row.id ?? i),
        title: sessionTitle(row),
        dateMs,
        dateLabel: dateMs ? new Date(dateMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '',
        score: sessionScore(row),
        feedbackHref: '/hatch/learn/history',
      };
    });
    return { ...buildPracticeHistoryKpiPanels(rows)['Average score'], title: 'Average practice score' };
  }, [sessions]);

  const band = avg != null ? scoreBand(avg) : null;
  const TrendIcon = delta != null && delta < 0 ? TrendingDown : TrendingUp;

  return (
    <section
      role="button"
      tabIndex={0}
      onClick={() => setOpen(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setOpen(true);
        }
      }}
      className={cn(REP_CARD_SURFACE, REP_CARD_INTERACTIVE, className)}
      aria-label="Average practice score"
    >
      <RepCardHeader title="Your score" description={count > 1 ? `Your last ${Math.min(count, CHART_POINTS)} scored roleplays` : 'Score trend across your roleplays'} icon={BarChart3} tone="blue" />

      <div className="flex flex-1 flex-col px-5 pb-4 sm:px-6">
        {isLoading ? (
          <div className="space-y-3" aria-busy="true">
            <div className="h-9 w-40 sn-sk rounded-lg" />
            <div className="h-44 w-full sn-sk rounded-xl" />
          </div>
        ) : count > 0 && avg != null ? (
          <>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
              <p className="text-[2rem] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[color:var(--t1)]">
                {avg}
                <span className="ml-1 text-sn-sm font-medium tracking-normal text-[color:var(--t3)]">avg</span>
              </p>
              {band ? (
                <span className={cn('mb-0.5 rounded-full px-2.5 py-0.5 text-sn-xs font-semibold', band.className)}>{band.label}</span>
              ) : null}
              {delta != null && delta !== 0 ? (
                <span
                  className={cn(
                    'mb-0.5 inline-flex items-center gap-1 text-sn-xs font-semibold tabular-nums',
                    delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
                  )}
                >
                  <TrendIcon className="size-3.5" aria-hidden />
                  {delta > 0 ? '+' : ''}
                  {delta} recent
                </span>
              ) : null}
              <span className="mb-0.5 ml-auto text-sn-xs text-[color:var(--t2)]">
                Best <span className="font-semibold tabular-nums text-[color:var(--t1)]">{best}</span>
              </span>
            </div>

            <div className="mt-5 h-60 min-h-0 w-full flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={points} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barCategoryGap="22%">
                  <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--t3)' }} axisLine={false} tickLine={false} minTickGap={16} />
                  <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 10, fill: 'var(--t3)' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ScoreTooltip />} cursor={{ fill: 'color-mix(in oklab, var(--t1) 5%, transparent)' }} />
                  <Bar dataKey="score" radius={[6, 6, 2, 2]} maxBarSize={34}>
                    {points.map((p) => (
                      <Cell key={p.idx} fill={barColor(p.score)} fillOpacity={0.85} />
                    ))}
                  </Bar>
                  <Line
                    type="monotone"
                    dataKey="roll"
                    stroke="var(--blue)"
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 4, fill: 'var(--blue)', stroke: 'var(--s1)', strokeWidth: 2 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[color:var(--t2)]">
              {[
                { label: 'Strong 80+', className: 'bg-emerald-500' },
                { label: 'On track 60–79', className: 'bg-amber-500' },
                { label: 'Needs work', className: 'bg-rose-500' },
              ].map((l) => (
                <span key={l.label} className="inline-flex items-center gap-1.5">
                  <span className={cn('size-2.5 rounded-[3px]', l.className)} aria-hidden />
                  {l.label}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded-full bg-[color:var(--blue)]" aria-hidden />
                5 session average
              </span>
              <span className="ml-auto tabular-nums text-[color:var(--t3)]">{count} scored total</span>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
            <p className="text-[15px] font-semibold text-[color:var(--t1)]">No scored practice yet</p>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">Run a roleplay and your score trend appears here.</p>
          </div>
        )}
      </div>

      <RepCardFooter>
        <span className="text-sn-xs text-[color:var(--t3)]">Click for breakdown</span>
        <RepCardLink href={count > 0 ? '/hatch/learn/analytics' : '/training'}>
          {count > 0 ? 'Analytics' : 'Start practice'}
        </RepCardLink>
      </RepCardFooter>

      <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <AnalyticsNumberBreakdown open={open} onClose={() => setOpen(false)} panel={panel} />
      </div>
    </section>
  );
}
