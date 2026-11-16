'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart2, CheckCircle2, Target } from 'lucide-react';
import { REP_CARD_SURFACE } from '@/features/home/RepOverviewCardShell';
import { useRepHomeSessionsQuery } from '@/features/home/RepGrowthCards';
import { sessionDateMs, sessionScore } from '@/features/home/RepHomePracticeScoreCard';
import { resolveImprovePracticeHref } from '@/features/home/resolveImprovePracticeHref';
import { authFetch } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import { type WeeklyIntelligenceReport } from '@/components/analytics/WeeklyIntelligencePanel';
import { repAnalyticsQueryKey, repAnalyticsUrl } from '@/features/analytics/rep/repAnalyticsFetch';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { cn } from '@/lib/utils';

const CARD_PAD = 'p-4 sm:p-5';

function strList(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())
    : [];
}

/**
 * Period coaching: last scored session first (fast), then weekly-intelligence LLM when ready.
 * Card chrome matches admin overview section cards.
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

  return (
    <section
      className={cn(REP_CARD_SURFACE, 'flex h-full scroll-mt-4 flex-col overflow-hidden', className)}
      aria-label="Your coaching focus"
    >
      <div className={cn(CARD_PAD, 'pb-2')}>
        <h3 className="text-sn-lg font-semibold text-[color:var(--t1)]">Your coaching focus</h3>
        <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">
          Strengths and next skills from recent scored practice
        </p>
      </div>

      {loading ? (
        <div className={cn('space-y-2', CARD_PAD, 'pt-0')} aria-busy>
          <div className="h-14 sn-sk rounded-xl" />
          <div className="h-14 sn-sk rounded-xl" />
        </div>
      ) : !focus.working && !focus.improve ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-5 py-8 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-[color:var(--gt)] text-[color:var(--g)]">
            <Target className="size-5" aria-hidden />
          </span>
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">No coaching notes yet</p>
          <p className="max-w-[28ch] text-sn-xs leading-snug text-[color:var(--t2)]">
            Finish a scored practice session and your strengths and focus areas show up here.
          </p>
          <Link
            href="/training#training-hub-practice"
            className="mt-1 inline-flex items-center gap-1 text-[14px] font-medium text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
          >
            Start practice
            <span aria-hidden>→</span>
          </Link>
        </div>
      ) : (
        <div className={cn('flex flex-1 flex-col gap-2', CARD_PAD, 'pt-1')}>
          {focus.working ? (
            <div className="rounded-[14px] border border-[color:color-mix(in_oklab,var(--g)_28%,var(--line2))] bg-[color:var(--gt)] p-4">
              <p className="flex items-center gap-1.5 text-[15px] font-bold leading-snug text-[color:var(--g)]">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                What&apos;s working
              </p>
              <p className="mt-3 line-clamp-3 text-[14px] font-normal leading-[1.5] text-[color:var(--t1)]">
                {focus.working}
              </p>
              <Link
                href="/training#training-hub-practice"
                className="mt-3 inline-flex items-center gap-0.5 text-[14px] font-medium text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
              >
                Practice this skill
                <span aria-hidden>→</span>
              </Link>
            </div>
          ) : null}

          {focus.improve ? (
            <div className="rounded-[14px] border border-[color:color-mix(in_oklab,var(--a)_30%,var(--line2))] bg-[color:var(--at)] p-4">
              <p className="flex items-center gap-1.5 text-[15px] font-bold leading-snug text-[color:var(--a)]">
                <BarChart2 className="size-4 shrink-0" strokeWidth={2.25} aria-hidden />
                Keep improving
              </p>
              <p className="mt-3 line-clamp-3 text-[14px] font-normal leading-[1.5] text-[color:var(--t1)]">
                {focus.improve}
              </p>
              <Link
                href={practiceHref}
                className="mt-3 inline-flex items-center gap-0.5 text-[14px] font-medium text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
              >
                Practice this skill
                <span aria-hidden>→</span>
              </Link>
            </div>
          ) : null}
        </div>
      )}

      <div className={cn('mt-auto border-t border-[color:var(--line2)]', CARD_PAD, 'py-3')}>
        <Link
          href="/analytics"
          className="inline-flex items-center gap-1 text-[14px] font-medium text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
        >
          Open practice insights
          <span aria-hidden>→</span>
        </Link>
      </div>
    </section>
  );
}
