'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Check, ChevronRight, GraduationCap, Lock, PlayCircle } from 'lucide-react';
import { REP_HOME_ENROLLMENT_EVENT } from '@/features/home/repHomeEnrollmentSync';
import {
  REP_HOME_STALE_MS,
  fetchRepHomeLearnProgress,
  resolveRepHomeProgressEnrollmentId,
} from '@/features/home/repHomeQueries';
import {
  REP_HOME_GC_MS,
  REP_HOME_ENROLLMENTS_STALE_MS,
  repHomeEnrolledCoursesQueryKey,
  repHomeProgressQueryKey,
} from '@/features/home/repHomeQueryKeys';
import { fetchRepHomeEnrolledCourses } from '@/features/home/repHomeEnrolledCourses';
import { moduleBlockPct, orderedModules, pickResumeModule } from '@/features/home/repHomeResumeUtils';
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants';
import { repOverviewCopy } from '@/lib/branding/repOverviewCopy';
import {
  REP_CARD_SURFACE,
  RepCardFooter,
  RepCardHeader,
  RepCardLink,
  RepProgressBar,
} from '@/features/home/RepOverviewCardShell';
import { hatchLearnModuleHref } from '@/lib/hatch/hatchLearnModuleHref';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

const UPCOMING_COUNT = 4;

/** Rep counterpart to the admin Company Information card: where you are in your course and what is next. */
export function RepContinueLearningCard({ className }: { className?: string }) {
  const { user, initialized } = useAuthStore();
  const enabled = Boolean(user?.id && initialized);
  const [eventEnrollmentId, setEventEnrollmentId] = useState<string | null>(null);

  useEffect(() => {
    const onChanged = (e: Event) => {
      const id = (e as CustomEvent<{ enrollmentId?: string }>).detail?.enrollmentId;
      if (typeof id === 'string' && id.length > 0) setEventEnrollmentId(id);
    };
    window.addEventListener(REP_HOME_ENROLLMENT_EVENT, onChanged);
    return () => window.removeEventListener(REP_HOME_ENROLLMENT_EVENT, onChanged);
  }, []);

  const enrolledQuery = useQuery({
    queryKey: repHomeEnrolledCoursesQueryKey(user?.id),
    queryFn: fetchRepHomeEnrolledCourses,
    enabled,
    staleTime: REP_HOME_ENROLLMENTS_STALE_MS,
    gcTime: REP_HOME_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const enrollmentIds = useMemo(
    () =>
      (enrolledQuery.data ?? [])
        .map((row) => row.enrollmentId?.trim())
        .filter((id): id is string => Boolean(id)),
    [enrolledQuery.data],
  );

  const enrollmentId = useMemo(
    () => resolveRepHomeProgressEnrollmentId({ enrollmentIds, eventEnrollmentId, userId: user?.id }),
    [enrollmentIds, eventEnrollmentId, user?.id],
  );

  const progressQuery = useQuery({
    queryKey: repHomeProgressQueryKey(user?.id, enrollmentId),
    queryFn: () => fetchRepHomeLearnProgress(enrollmentId ? { enrollmentId } : undefined),
    enabled: Boolean(enabled && enrollmentId),
    staleTime: REP_HOME_STALE_MS,
    gcTime: REP_HOME_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    placeholderData: (prev) => prev,
  });

  const learn = progressQuery.data ?? null;
  const modules = useMemo(() => orderedModules(learn), [learn]);
  const resumeMod = useMemo(() => pickResumeModule(modules), [modules]);
  const isDone = (status?: string | null) => (status ?? '').toLowerCase() === 'completed';
  const done = modules.filter((m) => isDone(m.progress_status)).length;
  const total = modules.length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const courseComplete = total > 0 && done === total;
  const resumeIndex = resumeMod ? modules.findIndex((m) => m.id === resumeMod.id) : -1;
  const following = resumeIndex >= 0 ? modules.slice(resumeIndex + 1, resumeIndex + 1 + UPCOMING_COUNT) : [];

  const loading =
    !enabled ||
    (enrolledQuery.isPending && !enrolledQuery.isError) ||
    (Boolean(enrollmentId) && progressQuery.isPending && !progressQuery.isError);

  const continueHref = resumeMod
    ? hatchLearnModuleHref(resumeMod.id, {
        courseId: learn?.course_id ?? null,
        enrollmentId: learn?.enrollment_id ?? enrollmentId ?? null,
      })
    : REP_HOME_PROGRAMS_PATH;
  const ctaLabel = courseComplete ? 'Review' : done > 0 || (resumeMod && moduleBlockPct(resumeMod) > 0) ? 'Continue' : 'Start';
  const resumePct = resumeMod ? moduleBlockPct(resumeMod) : 0;

  return (
    <section aria-label="Continue learning" className={cn(REP_CARD_SURFACE, className)}>
      <RepCardHeader
        variant="info"
        title="Continue learning"
        info={repOverviewCopy.continueLearning}
        meta={learn?.course_title?.trim() || (total ? undefined : 'No course assigned yet')}
      />

      {loading ? (
        <div className="space-y-4 px-5 pb-6 sm:px-6" aria-busy="true">
          <div className="h-9 w-24 sn-sk rounded-lg" />
          <div className="h-2 w-full sn-sk rounded-full" />
          <div className="h-24 sn-sk rounded-xl" />
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-8 sn-sk rounded-lg" />
          ))}
        </div>
      ) : total === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-12 text-center">
          <span className="mb-1 flex size-12 items-center justify-center rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)]">
            <BookOpen className="size-5" aria-hidden />
          </span>
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">No course assigned yet</p>
          <p className="max-w-xs text-sn-sm leading-relaxed text-[color:var(--t2)]">
            Your manager assigns courses. Sharpen your pitch in the Training Hub while you wait.
          </p>
          <div className="mt-3">
            <RepCardLink href="/training">Open Training Hub</RepCardLink>
          </div>
        </div>
      ) : (
        <>
          <div className="px-5 sm:px-6">
            <div className="flex items-end justify-between gap-3">
              <p className="text-[2rem] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[color:var(--t1)]">
                {pct}
                <span className="ml-0.5 text-lg font-medium text-[color:var(--t2)]">%</span>
              </p>
              <p className="pb-0.5 text-sn-sm text-[color:var(--t2)]">
                <span className="font-semibold tabular-nums text-[color:var(--t1)]">{done}</span> of {total} modules
              </p>
            </div>
            <RepProgressBar value={pct} className="mt-3" />
          </div>

          {resumeMod && !courseComplete ? (
            <Link
              href={continueHref}
              className={cn(
                'group mx-5 mt-5 flex items-center gap-4 rounded-xl border p-4 sm:mx-6',
                'border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_7%,transparent)]',
                'transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)]',
              )}
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[color:var(--blue)] text-white shadow-[0_6px_16px_-6px_var(--blue)]">
                <PlayCircle className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">
                  Up next · Module {String(resumeIndex + 1).padStart(2, '0')}
                </span>
                <span className="mt-0.5 block truncate text-[15px] font-semibold text-[color:var(--t1)]">
                  {resumeMod.title}
                </span>
                {resumePct > 0 ? (
                  <span className="mt-1 block text-sn-xs text-[color:var(--t2)]">{resumePct}% through this module</span>
                ) : null}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[color:var(--blue)] px-3 py-1.5 text-sn-sm font-semibold text-white transition-colors group-hover:bg-[color:var(--blue-h)]">
                {ctaLabel}
                <ChevronRight className="size-3.5" aria-hidden />
              </span>
            </Link>
          ) : courseComplete ? (
            <div className="mx-5 mt-5 flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-4 sm:mx-6">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white">
                <Check className="size-5" strokeWidth={2.5} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-[color:var(--t1)]">Course complete</p>
                <p className="text-sn-xs text-[color:var(--t2)]">Revisit any module to keep it fresh.</p>
              </div>
            </div>
          ) : null}

          {following.length > 0 ? (
            <div className="mt-5 min-h-0 flex-1 px-5 pb-5 sm:px-6">
              <p className="mb-2 text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">Coming up</p>
              <ol className="relative">
                {following.map((mod, i) => {
                  const index = modules.findIndex((m) => m.id === mod.id) + 1;
                  const completed = isDone(mod.progress_status);
                  const isLast = i === following.length - 1;
                  return (
                    <li key={mod.id} className="relative flex items-center gap-3 py-2">
                      {!isLast ? (
                        <span
                          className="absolute left-[11px] top-[calc(50%+12px)] h-[calc(100%-16px)] w-px bg-[color:var(--line2)]"
                          aria-hidden
                        />
                      ) : null}
                      <span
                        className={cn(
                          'relative z-[1] flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums',
                          completed
                            ? 'bg-emerald-500 text-white'
                            : 'border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]',
                        )}
                      >
                        {completed ? <Check className="size-3" strokeWidth={3} aria-label="Completed" /> : index}
                      </span>
                      <span
                        className={cn(
                          'min-w-0 flex-1 truncate text-sn-sm',
                          completed ? 'text-[color:var(--t2)]' : 'font-medium text-[color:var(--t1)]',
                        )}
                      >
                        {mod.title}
                      </span>
                      {!completed ? <Lock className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-label="Locked" /> : null}
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : (
            <div className="flex-1" />
          )}

          <RepCardFooter>
            <span className="text-sn-xs text-[color:var(--t2)]">
              {courseComplete ? 'All modules completed' : `${total - done} module${total - done === 1 ? '' : 's'} to go`}
            </span>
            <RepCardLink href={REP_HOME_PROGRAMS_PATH}>All courses</RepCardLink>
          </RepCardFooter>
        </>
      )}
    </section>
  );
}
