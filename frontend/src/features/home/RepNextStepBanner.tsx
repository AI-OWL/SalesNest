'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { Target } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import {
  getProgress,
  postRepHomeCoachingBrief,
  type RepHomeCoachingBriefResponse,
  type RepHomeCoachingModuleSnapshot,
} from '@/features/hatch-learning/api';
import { useRepHomeSessionsQuery } from '@/features/home/RepGrowthCards';
import {
  REP_HOME_GC_MS,
  REP_HOME_ENROLLMENTS_STALE_MS,
  REP_HOME_STALE_MS,
  repHomeEnrolledCoursesQueryKey,
  repHomeProgressQueryKey,
} from '@/features/home/repHomeQueryKeys';
import { fetchRepHomeEnrolledCourses } from '@/features/home/repHomeEnrolledCourses';
import { resolveRepHomeProgressEnrollmentId } from '@/features/home/repHomeQueries';
import { authFetch } from '@/lib/api/authFetch';
import type { GamificationSummary } from '@/features/gamification/api';
import { cn } from '@/lib/utils';
import { REP_OVERVIEW_CAPTION } from '@/features/home/repHomePageChrome';

function toSnapshot(mod: {
  title: string;
  progress_status: string;
  module_score?: number | null;
  voice_score?: number | null;
  assessment_quiz_score?: number | null;
  mcq_score?: number | null;
  activity_score?: number | null;
  blocks_completed: number;
  blocks_total: number;
}): RepHomeCoachingModuleSnapshot {
  return {
    title: mod.title,
    progress_status: mod.progress_status,
    module_score: mod.module_score ?? null,
    voice_score: mod.voice_score ?? null,
    assessment_quiz_score: mod.assessment_quiz_score ?? null,
    mcq_score: mod.mcq_score ?? null,
    activity_score: mod.activity_score ?? null,
    blocks_completed: mod.blocks_completed ?? 0,
    blocks_total: mod.blocks_total ?? 0,
  };
}

/** LLM next-practice CTA — shows a fast fallback, then upgrades when the brief arrives. */
export function RepNextStepBanner({ className }: { className?: string }) {
  const reduceMotion = useReducedMotion();
  const { user, initialized } = useAuthStore();
  const enabled = Boolean(user?.id && initialized);
  const sessionsQuery = useRepHomeSessionsQuery();

  const enrolledQuery = useQuery({
    queryKey: repHomeEnrolledCoursesQueryKey(user?.id),
    queryFn: fetchRepHomeEnrolledCourses,
    enabled,
    staleTime: REP_HOME_ENROLLMENTS_STALE_MS,
    gcTime: REP_HOME_GC_MS,
  });

  const enrollmentIds = useMemo(
    () =>
      (enrolledQuery.data ?? [])
        .map((row) => row.enrollmentId?.trim())
        .filter((id): id is string => Boolean(id)),
    [enrolledQuery.data],
  );

  const enrollmentId = useMemo(
    () => resolveRepHomeProgressEnrollmentId({ enrollmentIds, eventEnrollmentId: null, userId: user?.id }),
    [enrollmentIds, user?.id],
  );

  const progressQuery = useQuery({
    queryKey: [...repHomeProgressQueryKey(user?.id, enrollmentId), 'full'],
    queryFn: async () => {
      const res = await getProgress({ enrollmentId: enrollmentId ?? undefined, view: 'full' });
      if (res.status === 404) return null;
      if (res.error && /no active enrollment/i.test(res.error)) return null;
      if (res.error) throw new Error(res.error);
      return res.data;
    },
    enabled: Boolean(enabled && enrollmentId),
    staleTime: REP_HOME_STALE_MS,
    gcTime: REP_HOME_GC_MS,
  });

  const gamQuery = useQuery({
    queryKey: ['gamification-me', user?.id],
    queryFn: async () => {
      const r = await authFetch<GamificationSummary>('/api/gamification/me');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled,
    staleTime: 60_000,
  });

  const inputsReady =
    enabled &&
    !sessionsQuery.isPending &&
    !enrolledQuery.isPending &&
    (!enrollmentId || !progressQuery.isPending);

  // Stable key — do NOT include dataUpdatedAt. Refetching on every progress/session
  // tick swapped short `reason` ↔ long `coaching_summary` and felt like the copy was
  // flipping between a sentence and a paragraph.
  const briefQuery = useQuery({
    queryKey: ['rep-home', 'coaching-brief', user?.id, enrollmentId],
    queryFn: async ({ signal }) => {
      const progress = progressQuery.data;
      const sessions = sessionsQuery.data ?? [];
      const modules = (progress?.modules ?? []).map(toSnapshot);
      const res = await postRepHomeCoachingBrief(
        {
          course_progress_percent: progress?.progress_percent ?? 0,
          practice_sessions_total: sessions.length,
          gamification_avg_score: gamQuery.data?.average_score ?? null,
          modules_snapshot: modules,
        },
        { signal, timeoutMs: 90_000 },
      );
      if (res.error || !res.data) throw new Error(res.error || 'Could not load next step');
      return res.data;
    },
    enabled: inputsReady,
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: 1,
  });

  const brief = briefQuery.data ?? null;
  const headline = brief ? practiceHeadline(brief) : 'Start a practice session';
  // Banner body uses ONLY the one-sentence `reason`. Full `coaching_summary` belongs
  // elsewhere — falling back to it made the UI jump from a sentence to a paragraph.
  const support = oneSentence(
    brief
      ? brief.reason?.trim() ||
        'Practice the skill that will help your next conversation.'
      : 'Complete a roleplay to unlock a personalized next step.',
  );

  return (
    <motion.section
      aria-label="Your next step"
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { type: 'spring', stiffness: 420, damping: 28, mass: 0.85 }
      }
      className={cn(
        'flex flex-col gap-3 rounded-[14px] border border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))]',
        'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))] px-4 py-3.5',
        'sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s1))] text-[color:var(--blue)]">
          <Target className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{headline}</p>
          <p className="mt-0.5 text-sn-xs leading-snug text-[color:var(--t2)]">{support}</p>
          {inputsReady && briefQuery.isPending && !brief ? (
            <p className={cn('mt-1', REP_OVERVIEW_CAPTION)}>Personalizing your next step…</p>
          ) : null}
        </div>
      </div>
      <Link
        href="/training#training-hub-practice"
        className="inline-flex shrink-0 items-center justify-center rounded-[10px] bg-[color:var(--blue)] px-3.5 py-2 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
      >
        Start practice
      </Link>
    </motion.section>
  );
}

function practiceHeadline(brief: RepHomeCoachingBriefResponse): string {
  const title = brief.scenario_title?.trim();
  if (title && title.length <= 72) return `Practice ${title.replace(/^practice\s+/i, '')}`;
  const weak = brief.weak_module?.trim();
  if (weak) return `Practice ${weak}`;
  return 'Practice your next conversation';
}

/** Banner body: one sentence only — title + CTA already carry the rest. */
function oneSentence(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Practice the skill that will help your next conversation.';
  const match = cleaned.match(/^(.+?[.!?])(?:\s|$)/);
  const first = (match?.[1] ?? cleaned).trim();
  return first.length > 140 ? `${first.slice(0, 137).trimEnd()}…` : first;
}
