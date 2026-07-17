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
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary';
import { REP_HOME_ENROLLMENT_EVENT, dispatchRepHomeEnrollmentChanged } from '@/features/home/repHomeEnrollmentSync';
import {
  REP_HOME_STALE_MS,
  fetchRepHomeLearnProgress,
  getStoredRepHomeEnrollmentId,
  repHomeProgressQueryKey,
  resolveRepHomeProgressEnrollmentId,
  setStoredRepHomeEnrollmentId,
} from '@/features/home/repHomeQueries';
import {
  REP_HOME_GC_MS,
  REP_HOME_ENROLLMENTS_STALE_MS,
  repHomeEnrolledCoursesQueryKey,
  repHomeLibraryCatalogQueryKey,
} from '@/features/home/repHomeQueryKeys';
import {
  fetchRepHomeEnrolledCourses,
  mergeEnrolledCoursesWithLibrary,
  repHomeEnrollmentCourseTitle,
} from '@/features/home/repHomeEnrolledCourses';
import { resolveLearnerLessonProgressDisplay } from '@/features/home/repHomeLessonProgress';
import { resolveRepHomeCourseMapModules } from '@/features/home/repHomeModuleFallback';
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
import UniqueLoading from '@/components/ui/morph-loading';

const SECTION_CLASS = 'w-full shrink-0 scroll-mt-[calc(52px+1.25rem)] sm:scroll-mt-28';

function CourseMapLoading() {
  return (
    <div
      className="flex w-full min-h-[calc(100dvh-10rem)] flex-1 items-center justify-center"
      aria-busy="true"
      aria-label="Loading your course map"
    >
      <div className="flex flex-col items-center gap-4">
        <UniqueLoading variant="morph" size="md" />
        <p className="text-xs font-medium tracking-wide text-[color:var(--t2)]">
          Loading your course map
        </p>
      </div>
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
    staleTime: REP_HOME_ENROLLMENTS_STALE_MS,
    gcTime: REP_HOME_GC_MS,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: 1,
  });

  const libraryCatalogQuery = useQuery({
    queryKey: repHomeLibraryCatalogQueryKey(user?.id),
    queryFn: fetchHatchCoursesForLibrary,
    enabled: Boolean(user?.id && authInitialized),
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
    queryFn: () =>
      fetchRepHomeLearnProgress(
        progressEnrollmentId ? { enrollmentId: progressEnrollmentId } : undefined,
      ),
    enabled: Boolean(user?.id && authInitialized && progressEnrollmentId),
    staleTime: REP_HOME_STALE_MS,
    gcTime: REP_HOME_GC_MS,
    // Progress changes when leaving a module room; always revalidate on return.
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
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
    const modules = resolveRepHomeCourseMapModules(
      learn?.modules,
      activeEnrollment,
      learn?.status,
      learn?.completed_at,
    );
    return [...modules].sort((a, b) => a.order_index - b.order_index);
  }, [learn?.modules, learn?.status, learn?.completed_at, activeEnrollment]);

  /** Re-read local lesson flow progress when returning from the learn workspace. */
  const [lessonProgressTick, setLessonProgressTick] = useState(0);
  useEffect(() => {
    const bump = () => setLessonProgressTick((t) => t + 1);
    window.addEventListener('focus', bump);
    document.addEventListener('visibilitychange', bump);
    return () => {
      window.removeEventListener('focus', bump);
      document.removeEventListener('visibilitychange', bump);
    };
  }, []);

  /** First fetch only — show enrollments as soon as they land; progress fills in after. */
  const showCourseMapLoading =
    !authInitialized || !user?.id || coursesQuery.isPending;

  const courseId = learn?.course_id ?? activeEnrollment?.course.id ?? '';

  const courseProgress = useMemo(() => {
    // Re-read localStorage-backed lesson progress after focus/visibility bumps.
    void lessonProgressTick;
    if (!courseId) {
      return {
        pct: 0,
        completedLessons: 0,
        totalLessons: 0,
        completedModules: 0,
        totalModules: sortedModules.length,
      };
    }
    return resolveLearnerLessonProgressDisplay({
      courseId,
      outlineModules: [],
      progressModules: learn?.modules ?? sortedModules,
      enrollmentStatus: learn?.status ?? activeEnrollment?.enrollmentStatus ?? null,
      completedAt: learn?.completed_at ?? activeEnrollment?.completedAt ?? null,
    });
  }, [courseId, learn, sortedModules, activeEnrollment, lessonProgressTick]);

  const courseProgressPct = courseProgress.pct;
  const completedModules = courseProgress.completedModules;
  const totalModules = courseProgress.totalModules;
  const completedLessons = courseProgress.completedLessons;
  const totalLessons = courseProgress.totalLessons;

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
              Waiting for your admin to add you? No worries! Your lessons will show up here soon. In the meantime, go
              push some buttons and practice in the Training Hub.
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
    totalLessons > 0
      ? `${completedLessons} of ${totalLessons} lessons completed`
      : totalModules > 0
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
              {Boolean(learn) && (totalLessons > 0 || totalModules > 0) ? (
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
              No modules are available for this program yet. Check back when your admin adds content to the path.
            </p>
            {viewCoursesLink}
          </div>
        ) : (
          <SalesModuleCardsGrid
            modules={sortedModules}
            allModules={sortedModules}
            showRoad
            compact
            onOpenModule={(moduleId) => {
              const q = courseId
                ? `?course_id=${encodeURIComponent(courseId)}`
                : '';
              router.push(
                `/hatch/learn/modules/${encodeURIComponent(moduleId)}${q}`,
              );
            }}
          />
        )}
      </div>
    </section>
  );
}
