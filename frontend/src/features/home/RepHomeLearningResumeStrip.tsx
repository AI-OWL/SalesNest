'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, ChevronRight } from 'lucide-react';
import { repHomeLearningResumeStripVisible } from '@/features/home/repHomeLearningResumeStripVisibility';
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
import {
  moduleBlockPct,
  orderedModules,
  pickResumeModule,
} from '@/features/home/repHomeResumeUtils';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { hatchLearnModuleHref } from '@/lib/hatch/hatchLearnModuleHref';
import { REP_HOME_ENROLLMENT_EVENT } from '@/features/home/repHomeEnrollmentSync';

export type RepHomeLearningResumeStripProps = {
  className?: string;
  /** `sidebar` — light card in the primary nav rail; `banner` — legacy full-width top bar. */
  variant?: 'banner' | 'sidebar';
  collapsed?: boolean;
};

/**
 * Global “continue learning” bar for sales reps (mirrors {@link CompanyDnaResumeStrip}).
 * Rendered at the top of the shell scroll column on eligible routes.
 */
export function RepHomeLearningResumeStrip({
  className,
  variant = 'sidebar',
  collapsed = false,
}: RepHomeLearningResumeStripProps) {
  const pathname = usePathname() ?? '';
  const { user, role, initialized: authInitialized } = useAuthStore();

  const stripEnabled = repHomeLearningResumeStripVisible(pathname, role);
  const [eventEnrollmentId, setEventEnrollmentId] = useState<string | null>(null);

  useEffect(() => {
    const onChanged = (e: Event) => {
      const id = (e as CustomEvent<{ enrollmentId?: string }>).detail?.enrollmentId;
      if (typeof id === 'string' && id.length > 0) setEventEnrollmentId(id);
    };
    window.addEventListener(REP_HOME_ENROLLMENT_EVENT, onChanged);
    return () => window.removeEventListener(REP_HOME_ENROLLMENT_EVENT, onChanged);
  }, []);

  const enrolledCoursesQuery = useQuery({
    queryKey: repHomeEnrolledCoursesQueryKey(user?.id),
    queryFn: fetchRepHomeEnrolledCourses,
    enabled: Boolean(stripEnabled && user?.id && authInitialized),
    staleTime: REP_HOME_ENROLLMENTS_STALE_MS,
    gcTime: REP_HOME_GC_MS,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

  const enrollmentIds = useMemo(() => {
    return (enrolledCoursesQuery.data ?? [])
      .map((row) => row.enrollmentId?.trim())
      .filter((id): id is string => Boolean(id));
  }, [enrolledCoursesQuery.data]);

  const progressEnrollmentId = useMemo(
    () =>
      resolveRepHomeProgressEnrollmentId({
        enrollmentIds,
        eventEnrollmentId,
        userId: user?.id,
      }),
    [enrollmentIds, eventEnrollmentId, user?.id],
  );

  const progressQuery = useQuery({
    queryKey: repHomeProgressQueryKey(user?.id, progressEnrollmentId),
    queryFn: () =>
      fetchRepHomeLearnProgress(
        progressEnrollmentId ? { enrollmentId: progressEnrollmentId } : undefined,
      ),
    enabled: Boolean(stripEnabled && user?.id && authInitialized && progressEnrollmentId),
    staleTime: REP_HOME_STALE_MS,
    gcTime: REP_HOME_GC_MS,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    placeholderData: (prev) => prev,
  });

  const learn = progressQuery.data ?? null;
  const sorted = useMemo(() => orderedModules(learn), [learn]);
  const resumeMod = useMemo(() => pickResumeModule(sorted), [sorted]);
  const moduleIndex = resumeMod ? sorted.findIndex((m) => m.id === resumeMod.id) + 1 : 0;
  const barPct = resumeMod ? moduleBlockPct(resumeMod) : 0;

  const subtitle = useMemo(() => {
    if (!learn || !resumeMod || !sorted.length) return '';
    const desc = resumeMod.description?.trim();
    if (desc) return desc;
    const course = learn.course_title?.trim() || 'Your course';
    const blocks =
      (resumeMod.blocks_total ?? 0) > 0
        ? ` · ${resumeMod.blocks_completed ?? 0} / ${resumeMod.blocks_total ?? 0} blocks`
        : '';
    return `Module ${moduleIndex} of ${sorted.length} in ${course}${blocks}`;
  }, [learn, resumeMod, sorted, moduleIndex]);

  const stripHoverTitle = useMemo(() => {
    if (!resumeMod) return '';
    const bits = [`Next step in your course — ${resumeMod.title}`];
    if (subtitle.trim()) bits.push(subtitle.trim());
    return bits.join('\n\n');
  }, [resumeMod, subtitle]);

  if (!stripEnabled) return null;

  if (!authInitialized || !user?.id) return null;
  if (enrolledCoursesQuery.isFetching && enrolledCoursesQuery.data === undefined && !enrolledCoursesQuery.isError) {
    return null;
  }
  if (enrolledCoursesQuery.isError) return null;
  if (!enrollmentIds.length) return null;
  if (progressQuery.isFetching && progressQuery.data === undefined && !progressQuery.isError) return null;
  if (progressQuery.isError) return null;

  const hasModules = Boolean(learn && sorted.length > 0);
  if (!hasModules || !resumeMod) return null;

  const continueHref = hatchLearnModuleHref(resumeMod.id, {
    courseId: learn?.course_id ?? null,
    enrollmentId: learn?.enrollment_id ?? progressEnrollmentId ?? null,
  });

  if (variant === 'sidebar' && collapsed) {
    return (
      <Link
        href={continueHref}
        prefetch
        role="status"
        aria-live="polite"
        title={stripHoverTitle}
        aria-label={`Next step in your course: ${resumeMod.title}. ${barPct}% complete.`}
        className={cn('sn-sidebar__notification-mark', className)}
      >
        <BookOpen className="size-4 shrink-0" aria-hidden />
        <span className="sn-sidebar__notification-mark-dot sn-sidebar__notification-mark-dot--blue" aria-hidden />
      </Link>
    );
  }

  if (variant === 'sidebar') {
    return (
      <div role="status" aria-live="polite" className={cn('sn-sidebar__notification', className)}>
        <p className="text-[11px] font-semibold leading-snug text-[color:var(--t1)]" title={stripHoverTitle}>
          Next step in your course
        </p>
        <p className="mt-0.5 line-clamp-2 text-[10px] leading-relaxed text-[color:var(--t2)]">{resumeMod.title}</p>
        <div className="mt-2.5 flex min-w-0 items-center gap-2">
          <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
            <div className="h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${barPct}%` }} />
          </div>
          <span className="shrink-0 text-[10px] font-semibold tabular-nums text-[color:var(--t2)]">{barPct}%</span>
          <Link
            href={continueHref}
            prefetch
            className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[color:var(--blue)] px-2 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
            title={stripHoverTitle}
          >
            Continue
            <ChevronRight className="size-3 opacity-90" aria-hidden />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'sticky top-0 z-[14] box-border flex h-14 shrink-0 items-center overflow-hidden bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))]',
        'pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] sm:pl-6 sm:pr-6',
        className,
      )}
    >
      <div className="mx-auto flex h-full w-full min-w-0 max-w-[1400px] flex-nowrap items-center gap-3 overflow-hidden sm:gap-4">
        <div className="min-w-0 flex-1 overflow-hidden" title={stripHoverTitle}>
          <p className="truncate text-[12px] font-semibold leading-tight text-[color:var(--t1)]">
            <span className="font-semibold">Next step in your course</span>
            <span className="mx-1 text-[color:var(--t2)]">·</span>
            <span className="font-medium text-[color:var(--t1)]">{resumeMod.title}</span>
          </p>
        </div>

        <div className="flex shrink-0 flex-nowrap items-center gap-3 sm:gap-4">
          <div className="flex min-w-0 max-w-[min(220px,calc(100vw-10rem))] items-center gap-2 sm:max-w-[220px]">
            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
              <div className="h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${barPct}%` }} />
            </div>
            <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">{barPct}%</span>
          </div>
          <Link
            href={continueHref}
            prefetch
            className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-[color:var(--blue)] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
            title={stripHoverTitle}
          >
            Continue
            <ChevronRight className="size-3.5 opacity-90" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}
