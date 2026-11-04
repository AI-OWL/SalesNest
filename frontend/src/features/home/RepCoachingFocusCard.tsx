'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart2, CheckCircle2 } from 'lucide-react';
import {
  REP_CARD_SURFACE,
  RepCardHeader,
} from '@/features/home/RepOverviewCardShell';
import { useRepHomeSessionsQuery } from '@/features/home/RepGrowthCards';
import { sessionDateMs, sessionScore } from '@/features/home/RepHomePracticeScoreCard';
import { resolveImprovePracticeHref } from '@/features/home/resolveImprovePracticeHref';
import { authFetch } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import { type WeeklyIntelligenceReport } from '@/components/analytics/WeeklyIntelligencePanel';
import { repAnalyticsQueryKey, repAnalyticsUrl } from '@/features/analytics/rep/repAnalyticsFetch';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { cn } from '@/lib/utils';
import {
  REP_OVERVIEW_BODY_PRIMARY,
  REP_OVERVIEW_CARD_TITLE,
  REP_OVERVIEW_COACHING_BLOCK_TITLE,
  REP_OVERVIEW_COACHING_BLOCK_TITLE_AMBER,
  REP_OVERVIEW_LINK,
} from '@/features/home/repHomePageChrome';

function strList(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())
    : [];
}

/**
 * Period coaching: last scored session first (fast), then weekly-intelligence LLM when ready.
 * "Practice this skill" deep-links into Training Hub for the improve area.
 */
export function RepCoachingFocusCard({
  dateRange,
  className,
}: {
  dateRange: AnalyticsDateRange;
  className?: string;
}) {
  const userId = useAuthStore((s) => s.user?.id);
  const getToken = useAuthStore((s) => s.getToken);
  const sessionsQuery = useRepHomeSessionsQuery();

  const weeklyQuery = useQuery({
    queryKey: repAnalyticsQueryKey('weekly-intelligence', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<WeeklyIntelligenceReport>(
        repAnalyticsUrl('/api/analytics/weekly-intelligence', dateRange),
        { timeoutMs: 60_000 },
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
    retry: 0,
  });

  const focus = useMemo(() => {
    const last = (sessionsQuery.data ?? [])
      .filter((r) => sessionScore(r) != null)
      .sort((a, b) => (sessionDateMs(b) ?? 0) - (sessionDateMs(a) ?? 0))[0];
    const sessionWorking = last ? strList(last.strengths)[0] ?? null : null;
    const sessionImprove = last ? strList(last.improvements)[0] ?? null : null;

    const narrative = weeklyQuery.data?.narrative;
    const weekWorking = (narrative?.what_went_well ?? []).map((s) => s.trim()).filter(Boolean)[0] ?? null;
    const weekImprove =
      (narrative?.what_needs_work ?? []).map((s) => s.trim()).filter(Boolean)[0] ??
      (narrative?.one_thing_to_do?.trim() || null);

    const working = weekWorking ?? sessionWorking;
    const improve = weekImprove ?? sessionImprove;
    return { working, improve };
  }, [weeklyQuery.data, sessionsQuery.data]);

  const practiceQuery = useQuery({
    queryKey: ['rep-overview', 'improve-practice-href', userId, focus.improve],
    queryFn: () => resolveImprovePracticeHref(getToken, focus.improve ?? ''),
    enabled: Boolean(userId && focus.improve),
    staleTime: 10 * 60_000,
  });

  const practiceHref = practiceQuery.data ?? '/training#training-hub-practice';

  const loading = sessionsQuery.isPending && !sessionsQuery.isError;

  const workingCopy =
    focus.working ??
    'Complete your next scored practice session and we will highlight a strength you can repeat on calls.';
  const improveCopy =
    focus.improve ??
    'Run a scored roleplay in Training Hub to get a specific skill to work on next.';

  return (
    <section className={cn(REP_CARD_SURFACE, className)} aria-label="Your coaching focus">
      <RepCardHeader variant="minimal" dense title="Your coaching focus" />

      {loading ? (
        <div className="space-y-2 px-5 pb-4 sm:px-6" aria-busy="true">
          <div className="h-14 sn-sk rounded-xl" />
          <div className="h-14 sn-sk rounded-xl" />
        </div>
      ) : !focus.working && !focus.improve ? (
        <div className="flex flex-col items-center justify-center px-5 py-5 text-center sm:px-6">
          <p className={cn(REP_OVERVIEW_CARD_TITLE)}>No coaching notes yet</p>
          <p className={cn('mt-1 max-w-xs', REP_OVERVIEW_BODY_PRIMARY, 'text-[color:var(--t2)]')}>
            Finish a scored practice session and your strengths and focus areas show up here.
          </p>
          <Link
            href="/training#training-hub-practice"
            className={cn('mt-2 inline-block', REP_OVERVIEW_LINK)}
          >
            Start practice
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-2 px-5 pb-4 sm:px-6">
          <div
            className={cn(
              'rounded-[14px] border border-[color:color-mix(in_oklab,var(--g)_28%,var(--line2))] bg-[color:var(--gt)] p-4 sm:p-5',
            )}
          >
            <p className={REP_OVERVIEW_COACHING_BLOCK_TITLE}>
              <CheckCircle2 className="size-4 shrink-0" aria-hidden />
              What&apos;s working
            </p>
            <p className={cn('mt-3 line-clamp-3', REP_OVERVIEW_BODY_PRIMARY)}>{workingCopy}</p>
            <Link
              href="/training#training-hub-practice"
              className={cn('mt-3 inline-block', REP_OVERVIEW_LINK)}
            >
              Practice this skill →
            </Link>
          </div>

          <div
            className={cn(
              'rounded-[14px] border border-[color:color-mix(in_oklab,var(--a)_30%,var(--line2))] bg-[color:var(--at)] p-4 sm:p-5',
            )}
          >
            <p className={REP_OVERVIEW_COACHING_BLOCK_TITLE_AMBER}>
              <BarChart2 className="size-4 shrink-0" strokeWidth={2.25} aria-hidden />
              Keep improving
            </p>
            <p className={cn('mt-3 line-clamp-3', REP_OVERVIEW_BODY_PRIMARY)}>{improveCopy}</p>
            <Link
              href={practiceHref}
              className={cn('mt-3 inline-block', REP_OVERVIEW_LINK)}
            >
              Practice this skill →
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
