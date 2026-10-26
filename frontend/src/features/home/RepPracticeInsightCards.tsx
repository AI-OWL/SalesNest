'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, History } from 'lucide-react';
import { fetchTrainingSessionsList } from '@/features/training/fetchTrainingSessionsList';
import { REP_HOME_SESSIONS_QUERY_KEY, sessionDateMs, sessionScore } from '@/features/home/RepHomePracticeScoreCard';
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

function formatDuration(seconds: unknown): string | null {
  if (typeof seconds !== 'number' || seconds <= 0) return null;
  const m = Math.floor(seconds / 60);
  return m > 0 ? `${m} min` : `${Math.round(seconds)}s`;
}

function relativeDay(ms: number | null): string {
  if (ms == null) return '';
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Last few roleplays with score and the AI headline, each opening its feedback report. */
export function RepRecentSessionsCard() {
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
    <section className={REP_CARD_SURFACE} aria-label="Recent sessions">
      <RepCardHeader
        title="Recent sessions"
        description="Review feedback from your last roleplays"
        icon={History}
        tone="blue"
      />

      {isLoading ? (
        <div className="space-y-2 px-5 pb-5 sm:px-6" aria-busy="true">
          {Array.from({ length: RECENT_COUNT }).map((_, i) => (
            <div key={i} className="h-14 sn-sk rounded-xl" />
          ))}
        </div>
      ) : recent.length === 0 ? (
        <EmptyBody
          title="No sessions yet"
          hint="Your roleplays and their feedback will show up here."
          cta={{ href: '/training', label: 'Start your first roleplay' }}
        />
      ) : (
        <ul className="flex-1 px-3 pb-3 sm:px-4">
          {recent.map(({ row, i, ms }) => {
            const id = String(row.id ?? '');
            const score = sessionScore(row);
            const headline = typeof row.ai_headline === 'string' ? row.ai_headline.trim() : '';
            const meta = [relativeDay(ms), formatDuration(row.duration_seconds)].filter(Boolean).join(' · ');
            return (
              <li key={id || i}>
                <Link
                  href={id ? `/hatch/learn/history/${encodeURIComponent(id)}` : '/hatch/learn/history'}
                  className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-[color:color-mix(in_oklab,var(--t3)_10%,transparent)]"
                >
                  <span
                    className={cn(
                      'flex size-11 shrink-0 flex-col items-center justify-center rounded-xl ring-1 ring-inset',
                      score != null ? scoreTone(score) : 'bg-[color:var(--s2)] text-[color:var(--t3)] ring-[color:var(--line2)]',
                    )}
                  >
                    <span className="text-[15px] font-bold leading-none tabular-nums">{score ?? '–'}</span>
                    {score == null ? <span className="mt-0.5 text-[8px] font-semibold uppercase">No score</span> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sn-sm font-semibold text-[color:var(--t1)]">{sessionTitle(row, i)}</span>
                    <span className="mt-0.5 block truncate text-sn-xs text-[color:var(--t2)]">
                      {headline || meta || 'Practice session'}
                    </span>
                    {headline && meta ? (
                      <span className="block text-[11px] text-[color:var(--t3)]">{meta}</span>
                    ) : null}
                  </span>
                  <span className="hidden shrink-0 text-sn-xs font-semibold text-[color:var(--blue)] opacity-0 transition-opacity group-hover:opacity-100 sm:inline">
                    Feedback
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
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
