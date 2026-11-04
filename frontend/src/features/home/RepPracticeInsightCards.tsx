'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { fetchTrainingSessionsList } from '@/features/training/fetchTrainingSessionsList';
import { REP_HOME_SESSIONS_QUERY_KEY, sessionDateMs, sessionScore } from '@/features/home/RepHomePracticeScoreCard';
import { repOverviewCopy } from '@/lib/branding/repOverviewCopy';
import { REP_CARD_SURFACE, RepCardFooter, RepCardHeader, RepCardLink } from '@/features/home/RepOverviewCardShell';
import { cn } from '@/lib/utils';

const RECENT_COUNT = 4;

function EmptyBody({ title, hint, cta }: { title: string; hint: string; cta?: { href: string; label: string } }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
      <p className="text-[15px] font-semibold text-[color:var(--t1)]">{title}</p>
      <p className="mt-1 max-w-xs text-sn-sm text-[color:var(--t2)]">{hint}</p>
      {cta ? (
        <div className="mt-3">
          <RepCardLink href={cta.href}>{cta.label}</RepCardLink>
        </div>
      ) : null}
    </div>
  );
}

function scoreTone(score: number): string {
  if (score >= 80) return 'bg-emerald-500/12 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300';
  if (score >= 60) return 'bg-amber-500/12 text-amber-700 ring-amber-500/25 dark:text-amber-300';
  return 'bg-rose-500/12 text-rose-700 ring-rose-500/25 dark:text-rose-300';
}

function sessionTitle(row: Record<string, unknown>, index: number): string {
  for (const key of ['module_name', 'scenario_title', 'title', 'lead_display_name', 'lead_name', 'persona_name']) {
    const v = row[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return `Practice session ${index + 1}`;
}

function relativeDay(ms: number | null): string {
  if (ms == null) return '';
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Last few roleplays with score and feedback links — table layout matches the rep overview mockup. */
export function RepRecentSessionsCard({ className }: { className?: string }) {
  const { data: sessions = [], isLoading } = useQuery({
    queryKey: REP_HOME_SESSIONS_QUERY_KEY,
    queryFn: ({ signal }) => fetchTrainingSessionsList(signal),
    staleTime: 60_000,
  });

  const recent = useMemo(
    () =>
      sessions
        .map((row, i) => ({ row, i, ms: sessionDateMs(row) }))
        .sort((a, b) => (b.ms ?? 0) - (a.ms ?? 0))
        .slice(0, RECENT_COUNT),
    [sessions],
  );

  return (
    <section className={cn(REP_CARD_SURFACE, className)} aria-label="Recent practice">
      <RepCardHeader variant="info" title="Recent practice" info={repOverviewCopy.recentSessions} />

      {isLoading ? (
        <div className="space-y-2 px-5 pb-5 sm:px-6" aria-busy="true">
          {Array.from({ length: RECENT_COUNT }).map((_, i) => (
            <div key={i} className="h-12 sn-sk rounded-xl" />
          ))}
        </div>
      ) : recent.length === 0 ? (
        <EmptyBody
          title="No sessions yet"
          hint="Your roleplays and their feedback will show up here."
          cta={{ href: '/training', label: 'Start your first roleplay' }}
        />
      ) : (
        <div className="min-w-0 flex-1 overflow-x-auto px-3 pb-3 sm:px-5">
          <table className="w-full min-w-[28rem] border-collapse text-left">
            <thead>
              <tr className="border-b border-[color:var(--line2)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                <th className="px-2 pb-2.5 pt-0 font-semibold">Session</th>
                <th className="px-2 pb-2.5 pt-0 font-semibold">Score</th>
                <th className="px-2 pb-2.5 pt-0 font-semibold">Completed</th>
                <th className="px-2 pb-2.5 pt-0 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {recent.map(({ row, i, ms }) => {
                const id = String(row.id ?? '');
                const score = sessionScore(row);
                const href = id ? `/hatch/learn/history/${encodeURIComponent(id)}` : '/hatch/learn/history';
                return (
                  <tr
                    key={id || i}
                    className="border-b border-[color:var(--line2)]/70 last:border-0 transition-colors hover:bg-[color:var(--s3)]/50"
                  >
                    <td className="px-2 py-3">
                      <Link
                        href={href}
                        className="block truncate text-sn-sm font-semibold text-[color:var(--t1)] hover:text-[color:var(--blue)]"
                      >
                        {sessionTitle(row, i)}
                      </Link>
                    </td>
                    <td className="px-2 py-3">
                      <span
                        className={cn(
                          'inline-flex rounded-lg px-2 py-1 text-sn-xs font-semibold tabular-nums ring-1 ring-inset',
                          score != null
                            ? scoreTone(score)
                            : 'bg-[color:var(--s2)] text-[color:var(--t3)] ring-[color:var(--line2)]',
                        )}
                      >
                        {score != null ? `${score}/100` : '—'}
                      </span>
                    </td>
                    <td className="px-2 py-3 text-sn-sm tabular-nums text-[color:var(--t2)]">
                      {relativeDay(ms) || '—'}
                    </td>
                    <td className="px-2 py-3 text-right">
                      <Link
                        href={href}
                        className="inline-flex items-center gap-0.5 text-sn-sm font-semibold text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]"
                      >
                        View feedback
                        <ChevronRight className="size-3.5" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <RepCardFooter>
        <span className="text-sn-xs text-[color:var(--t2)]">
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">{sessions.length}</span> sessions total
        </span>
        <RepCardLink href="/hatch/learn/history">Practice history</RepCardLink>
      </RepCardFooter>
    </section>
  );
}
