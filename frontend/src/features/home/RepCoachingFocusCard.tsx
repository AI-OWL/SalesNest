'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Target } from 'lucide-react';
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

    // Prefer weekly LLM when present; otherwise use last-session notes immediately.
    const working = weekWorking ?? sessionWorking;
    const improve = weekImprove ?? sessionImprove;
    return {
      working,
      improve,
      source: weekWorking || weekImprove ? ('week' as const) : working || improve ? ('session' as const) : ('empty' as const),
    };
  }, [weeklyQuery.data, sessionsQuery.data]);

  const practiceQuery = useQuery({
    queryKey: ['rep-overview', 'improve-practice-href', userId, focus.improve],
    queryFn: () => resolveImprovePracticeHref(getToken, focus.improve ?? ''),
    enabled: Boolean(userId && focus.improve),
    staleTime: 10 * 60_000,
  });

  const practiceHref = practiceQuery.data ?? '/training#training-hub-practice';

  // Show session-based coaching as soon as sessions resolve — don't wait on weekly LLM.
  const loading = sessionsQuery.isPending && !sessionsQuery.isError;

  return (
    <section className={cn(REP_CARD_SURFACE, className)} aria-label="Your coaching focus">
      <RepCardHeader
        variant="info"
        title="Your coaching focus"
        info="What’s working and what to improve, from your weekly coaching brief or last scored practice."
      />

      {loading ? (
        <div className="space-y-3 px-5 pb-5 sm:px-6" aria-busy="true">
          <div className="h-20 sn-sk rounded-xl" />
          <div className="h-20 sn-sk rounded-xl" />
        </div>
      ) : !focus.working && !focus.improve ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
          <p className="text-[15px] font-bold text-[color:var(--t1)]">No coaching notes yet</p>
          <p className="mt-1 max-w-xs text-sn-sm text-[color:var(--t2)]">
            Finish a scored practice session and your strengths and focus areas show up here.
          </p>
          <Link
            href="/training#training-hub-practice"
            className="mt-3 inline-flex items-center gap-1 text-sn-sm font-bold text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]"
          >
            Start practice
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-3 px-5 pb-5 sm:px-6">
          <div className="rounded-xl bg-emerald-500/[0.06] p-3.5 ring-1 ring-inset ring-emerald-500/20">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-3.5" aria-hidden />
              What&apos;s working
            </p>
            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t1)]">
              {focus.working ?? 'Not enough scored practice yet to call out a strength.'}
            </p>
          </div>

          <div className="rounded-xl bg-amber-500/[0.07] p-3.5 ring-1 ring-inset ring-amber-500/25">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-amber-700 dark:text-amber-300">
              <Target className="size-3.5" strokeWidth={2.25} aria-hidden />
              Keep improving
            </p>
            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t1)]">
              {focus.improve ?? 'Not enough scored practice yet to recommend a focus area.'}
            </p>
            {focus.improve ? (
              <Link
                href={practiceHref}
                className="mt-2.5 inline-flex items-center gap-1 text-sn-sm font-bold text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]"
              >
                Practice this skill
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
