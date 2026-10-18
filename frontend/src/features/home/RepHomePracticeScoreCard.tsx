'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BarChart3 } from 'lucide-react';
import { fetchTrainingSessionsList } from '@/features/training/fetchTrainingSessionsList';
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

/** Compact practice score for reps on home — opens full practice history / analytics. */
export function RepHomePracticeScoreCard({ className }: { className?: string }) {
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

  return (
    <section
      className={cn(
        'rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] p-5 shadow-sm',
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
        className="mt-4 inline-flex items-center gap-1 text-sn-xs font-medium text-[color:var(--blue)]"
      >
        Open practice history
        <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </section>
  );
}
