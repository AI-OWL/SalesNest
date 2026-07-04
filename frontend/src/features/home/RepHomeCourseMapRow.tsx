'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, ChevronRight, Play } from 'lucide-react';
import { SalesModuleCardsGrid } from '@/features/hatch-learning/components/SalesModuleCardsGrid';
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { getProgress } from '@/features/hatch-learning/api';
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary';
import { REP_HOME_ENROLLMENT_EVENT, dispatchRepHomeEnrollmentChanged } from '@/features/home/repHomeEnrollmentSync';
import {
  REP_HOME_STALE_MS,
  getStoredRepHomeEnrollmentId,
  parseLearnProgress,
  repHomeProgressQueryKey,
  resolveRepHomeProgressEnrollmentId,
  setStoredRepHomeEnrollmentId,
} from '@/features/home/repHomeQueries';
import {
  REP_HOME_GC_MS,
  repHomeEnrolledCoursesQueryKey,
  repHomeLibraryCatalogQueryKey,
} from '@/features/home/repHomeQueryKeys';
import {
  fetchRepHomeEnrolledCourses,
  mergeEnrolledCoursesWithLibrary,
  repHomeEnrollmentCourseTitle,
} from '@/features/home/repHomeEnrolledCourses';
import { resolveRepHomeCourseMapModules } from '@/features/home/repHomeModuleFallback';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import {
  REP_HOME_NAV_LINK,
  REP_HOME_PRIMARY_BTN,
  REP_HOME_SECTION_DESC,
  REP_HOME_SECTION_EYEBROW,
  REP_HOME_SECTION_TITLE,
  REP_HOME_SELECT_CONTENT,
  REP_HOME_SELECT_ITEM,
  REP_HOME_SELECT_TRIGGER,
} from '@/features/home/repHomePageChrome';

const COMPLETED_STATUS = 'completed';

const SECTION_CLASS = 'w-full shrink-0 scroll-mt-[calc(52px+1.25rem)] sm:scroll-mt-28';

const COURSE_MAP_LOADING_MIN_H = 'min-h-[min(420px,55vh)]';

function CourseMapLoading({ label = 'Loading your course map' }: { label?: string }) {
  return (
    <div
      className={cn(COURSE_MAP_LOADING_MIN_H, 'flex w-full flex-col items-center justify-center')}
      aria-busy="true"
      aria-label={label}
    >
      <RouteMorphLoading label={label} variant="embedded" />
    </div>
  );
}

export function RepHomeCourseMapRow() {
  const router = useRouter();
  const { user, initialized: authInitialized } = useAuthStore();
  const [eventEnrollmentId, setEventEnrollmentId] = useState<string | null>(null);

  useEffect(() => {
    const onChanged = (e: Event) => {
      const id = (e as CustomEvent<{ enrollmentId?: string }>).detail?.enrollmentId;
      if (typeof id === 'string' && id.length > 0) setEventEnrollmentId(id);
    };
    window.addEventListener(REP_HOME_ENROLLMENT_EVENT, onChanged);
    return () => window.removeEventListener(REP_HOME_ENROLLMENT_EVENT, onChanged);
  }, []);

  const coursesQuery = useQuery({
    queryKey: repHomeEnrolledCoursesQueryKey(user?.id),
    queryFn: fetchRepHomeEnrolledCourses,
    enabled: Boolean(user?.id && authInitialized),
    staleTime: REP_HOME_STALE_MS,
    gcTime: REP_HOME_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const libraryCatalogQuery = useQuery({
    queryKey: repHomeLibraryCatalogQueryKey(user?.id),
    queryFn: fetchHatchCoursesForLibrary,
    enabled: Boolean(user?.id && authInitialized && (coursesQuery.data?.length ?? 0) > 0),
    staleTime: REP_HOME_STALE_MS,
    gcTime: REP_HOME_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const enrolledCourses = useMemo(() => {
    const base = coursesQuery.data ?? [];
    return mergeEnrolledCoursesWithLibrary(base, libraryCatalogQuery.data ?? []);
  }, [coursesQuery.data, libraryCatalogQuery.data]);

  const enrollmentIds = useMemo(
    () => enrolledCourses.map((row) => row.enrollmentId).filter(Boolean),
    [enrolledCourses],
  );

  const progressEnrollmentId = useMemo(
    () =>
      resolveRepHomeProgressEnrollmentId({
        enrollmentIds,
        eventEnrollmentId,
        userId: user?.id,
      }),
    [enrollmentIds, eventEnrollmentId, user?.id],
  );

  const effectiveEnrollmentId =
    enrollmentIds.length > 0 ? progressEnrollmentId : null;

  useEffect(() => {
    if (!user?.id || !enrollmentIds.length) return;
    const stored = getStoredRepHomeEnrollmentId(user.id);
    if (stored && enrollmentIds.includes(stored)) return;
    setStoredRepHomeEnrollmentId(user.id, enrollmentIds[0]);
  }, [user?.id, enrollmentIds]);

  const progressQuery = useQuery({
    queryKey: repHomeProgressQueryKey(user?.id, progressEnrollmentId),
    queryFn: async () =>
      parseLearnProgress(
        await getProgress(
          progressEnrollmentId ? { enrollmentId: progressEnrollmentId } : undefined,
        ),
      ),
    enabled: Boolean(user?.id && authInitialized && progressEnrollmentId),
    staleTime: REP_HOME_STALE_MS,
    gcTime: REP_HOME_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: (prev) => prev,
  });

  const learn = progressQuery.data ?? null;

  const activeEnrollment = useMemo(
    () => enrolledCourses.find((row) => row.enrollmentId === effectiveEnrollmentId),
    [enrolledCourses, effectiveEnrollmentId],
  );

  const selectEnrollment = (id: string) => {
    if (user?.id) setStoredRepHomeEnrollmentId(user.id, id);
    setEventEnrollmentId(id);
    dispatchRepHomeEnrollmentChanged(id);
  };

  const sortedModules = useMemo(() => {
    const modules = resolveRepHomeCourseMapModules(learn?.modules, activeEnrollment);
    return [...modules].sort((a, b) => a.order_index - b.order_index);
  }, [learn?.modules, activeEnrollment]);

  /** First fetch only — keep cached course map visible during background refetch. */
  const showCourseMapLoading =
    !authInitialized ||
    !user?.id ||
    coursesQuery.isPending ||
    Boolean(progressEnrollmentId && progressQuery.isPending && progressQuery.data === undefined);

  const courseProgress = useMemo(() => {
    const total = learn?.total_modules ?? sortedModules.length;
    const completed =
      learn?.completed_modules ??
      sortedModules.filter((m) => m.progress_status === COMPLETED_STATUS).length;
    let pct: number;
    if (typeof learn?.progress_percent === 'number') {
      pct = Math.min(100, Math.max(0, Math.round(learn.progress_percent)));
    } else if (total <= 0) {
      pct = 0;
    } else {
      pct = Math.min(100, Math.max(0, Math.round((completed / total) * 100)));
    }
    return { pct, completed, total };
  }, [learn, sortedModules]);

  const { pct: courseProgressPct, completed: completedModules, total: totalModules } = courseProgress;

  if (!authInitialized || !user?.id) {
    return (
      <section id="rep-course-map" className={SECTION_CLASS} aria-label="Course map">
        <CourseMapLoading />
      </section>
    );
  }

  if (coursesQuery.isError) {
    return (
      <section id="rep-course-map" className={SECTION_CLASS} aria-label="Course map">
        <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 py-8 text-center sm:px-6')}>
          <p className={REP_HOME_SECTION_TITLE}>Could not load your courses</p>
          <p className={cn(REP_HOME_SECTION_DESC, 'mt-2')}>
            Refresh the page or try again in a moment.
          </p>
          <button
            type="button"
            className={cn(REP_HOME_NAV_LINK, 'mt-4')}
            onClick={() => void coursesQuery.refetch()}
          >
            Try again
          </button>
        </div>
      </section>
    );
  }

  if (coursesQuery.isSuccess && !enrolledCourses.length) {
    return (
      <section id="rep-course-map" className={SECTION_CLASS} aria-label="Course map">
        <div
          className={cn(
            ENTERPRISE_SURFACE_PANEL,
            'relative overflow-hidden border-[color:var(--bb)] bg-[color:var(--blue)]/[0.06] px-6 py-12 sm:px-10 sm:py-16',
          )}
        >
          <div
            className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-[color:var(--blue)]/8 blur-3xl"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-[color:var(--blue)]/5 blur-3xl"
            aria-hidden
          />

          <div className="relative mx-auto flex max-w-md flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--blue)] shadow-[0_1px_12px_rgba(0,0,0,0.15)]">
              <BookOpen className="h-7 w-7" strokeWidth={1.5} aria-hidden />
            </div>
            <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
              Module path
            </p>
            <h2 className="mt-1.5 text-[clamp(1.125rem,2.4vw,1.35rem)] font-semibold leading-snug tracking-[-0.03em] text-[color:var(--t1)]">
              No assigned course yet
            </h2>
            <p className="mt-3 max-w-[42ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
              When your admin enrolls you in a program, your module path will show here. You can still use the
              Training Hub for practice while you wait.
            </p>
            <Link href="/training" className={cn(REP_HOME_PRIMARY_BTN, 'mt-7 h-9 px-4')}>
              <Play className="size-3.5" aria-hidden />
              Open Training Hub
              <ChevronRight className="size-3.5 opacity-90" aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const hasModules = sortedModules.length > 0;
  const activeCourseTitle =
    learn?.course_title?.trim() ||
    activeEnrollment?.course.title ||
    'Your course';

  const showCourseSelect = enrolledCourses.length > 1 && effectiveEnrollmentId;

  const progressLabel =
    totalModules > 0
      ? `${completedModules} of ${totalModules} modules completed`
      : 'Course progress';

  const viewCoursesLink = (
    <Link href={REP_HOME_PROGRAMS_PATH} className={cn(REP_HOME_PRIMARY_BTN, 'h-9 shrink-0 px-4')}>
      View courses
      <ChevronRight className="size-3.5 opacity-90" aria-hidden />
    </Link>
  );

  if (showCourseMapLoading) {
    return (
      <section id="rep-course-map" className={SECTION_CLASS} aria-label="Course map">
        <CourseMapLoading />
      </section>
    );
  }

  return (
    <section id="rep-course-map" className={SECTION_CLASS} aria-label="Course map">
      <div className="mb-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
            <div className="min-w-0 flex-1 space-y-2.5">
              <h2 className="text-[clamp(1.2rem,2.4vw,1.5rem)] font-bold leading-snug tracking-[-0.03em] text-[color:var(--t1)]">
                {activeCourseTitle}
              </h2>
              {Boolean(learn) && totalModules > 0 ? (
                <div className="flex max-w-xl items-center gap-3">
                  <div
                    className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--line2)]"
                    role="progressbar"
                    aria-valuenow={courseProgressPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${activeCourseTitle}, ${progressLabel}`}
                  >
                    <div
                      className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-300 ease-out"
                      style={{ width: `${courseProgressPct}%` }}
                    />
                  </div>
                  <span className="shrink-0 text-[13px] font-medium tabular-nums text-[color:var(--t2)]">
                    {courseProgressPct}%
                  </span>
                  <span className="shrink-0 text-[12px] text-[color:var(--t2)]">
                    · {progressLabel}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
              {showCourseSelect ? (
                <Select value={effectiveEnrollmentId} onValueChange={selectEnrollment}>
                  <SelectTrigger
                    aria-label="Choose course"
                    className={cn(REP_HOME_SELECT_TRIGGER, 'h-9 min-h-9 w-full sm:w-[min(100%,16rem)]')}
                  >
                    <SelectValue placeholder="Choose course" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    sideOffset={8}
                    align="end"
                    className={cn(REP_HOME_SELECT_CONTENT, 'max-h-[min(280px,70vh)]')}
                  >
                    {enrolledCourses.map((row) => (
                      <SelectItem
                        key={row.enrollmentId}
                        value={row.enrollmentId}
                        className={REP_HOME_SELECT_ITEM}
                      >
                        {repHomeEnrollmentCourseTitle(row)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : null}
              {viewCoursesLink}
            </div>
        </div>
      </div>

      <div className="pt-2 pb-4 sm:pt-4 sm:pb-8">
        {!hasModules ? (
          <div
            className={cn(
              ENTERPRISE_SURFACE_PANEL,
              'flex flex-col items-center justify-center gap-3 px-6 py-14 text-center',
            )}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[color:var(--s3)] text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--line2)]">
              <BookOpen className="h-6 w-6" strokeWidth={1.5} />
            </div>
            <p className="max-w-sm text-[13px] leading-relaxed text-[color:var(--t2)]">
              No published modules for this program yet. Check back when your admin adds content to the path.
            </p>
            {viewCoursesLink}
          </div>
        ) : (
          <SalesModuleCardsGrid
            modules={sortedModules}
            allModules={sortedModules}
            showRoad
            compact
            onOpenModule={(moduleId) =>
              router.push(`/hatch/learn/modules/${encodeURIComponent(moduleId)}`)
            }
          />
        )}
      </div>
    </section>
  );
}
