'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BarChart3 } from 'lucide-react';
import { fetchTrainingSessionsList } from '@/features/training/fetchTrainingSessionsList';
import { AnalyticsNumberBreakdown } from '@/components/analytics/AnalyticsNumberBreakdown';
import { buildPracticeHistoryKpiPanels } from '@/features/training/practiceHistoryKpiPanels';
import { cn } from '@/lib/utils';

function sessionScore(row: Record<string, unknown>): number | null {
  const v = row.overall_score ?? row.score;
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v);
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return null;
}

function sessionDateMs(row: Record<string, unknown>): number | null {
  const raw = row.completed_at ?? row.created_at ?? row.started_at;
  if (typeof raw !== 'string') return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function sessionTitle(row: Record<string, unknown>): string {
  const t = row.scenario_title ?? row.title ?? row.scenario_name;
  return typeof t === 'string' && t.trim() ? t.trim() : 'Practice session';
}

/** Compact practice score for reps on home — opens full practice history / analytics. */
export function RepHomePracticeScoreCard({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ['rep-home', 'practice-sessions'],
    queryFn: ({ signal }) => fetchTrainingSessionsList(signal),
    staleTime: 60_000,
  });

  const { avg, count } = useMemo(() => {
    const scores = sessions.map(sessionScore).filter((n): n is number => n != null);
    if (!scores.length) return { avg: null as number | null, count: 0 };
    return {
      avg: Math.round(scores.reduce((s, n) => s + n, 0) / scores.length),
      count: scores.length,
    };
  }, [sessions]);

  const panel = useMemo(() => {
    const rows = sessions.map((row, i) => {
      const dateMs = sessionDateMs(row);
      return {
        id: String(row.id ?? i),
        title: sessionTitle(row),
        dateMs,
        dateLabel: dateMs
          ? new Date(dateMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
          : '',
        score: sessionScore(row),
        feedbackHref: '/hatch/learn/history',
      };
    });
    return { ...buildPracticeHistoryKpiPanels(rows)['Average score'], title: 'Average practice score' };
  }, [sessions]);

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
      className={cn(
        'cursor-pointer rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] p-5 shadow-sm',
        'transition-[border-color,box-shadow] duration-200 hover:border-[color:var(--line2)] hover:shadow-md',
        className,
      )}
      aria-label="Average practice score"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
            Average practice score
          </p>
          {isLoading ? (
            <p className="mt-3 text-sn-sm text-[color:var(--t3)]">Loading…</p>
          ) : count > 0 && avg != null ? (
            <>
              <p className="mt-2 text-[28px] font-semibold tabular-nums tracking-tight text-[color:var(--t1)]">
                {avg}
              </p>
              <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
                {count} scored session{count === 1 ? '' : 's'}
              </p>
            </>
          ) : (
            <p className="mt-3 text-sn-sm text-[color:var(--t3)]">No practice yet</p>
          )}
        </div>
        <span className="flex size-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-700 dark:text-violet-400">
          <BarChart3 className="size-4" aria-hidden />
        </span>
      </div>
      <Link
        href="/hatch/learn/analytics"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        className="mt-4 inline-flex items-center gap-1 text-sn-xs font-medium text-[color:var(--blue)]"
      >
        Open practice history
        <ArrowRight className="size-3.5" aria-hidden />
      </Link>
      <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <AnalyticsNumberBreakdown open={open} onClose={() => setOpen(false)} panel={panel} />
      </div>
    </section>
  );
}
