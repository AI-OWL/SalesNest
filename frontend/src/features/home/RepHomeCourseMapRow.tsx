'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import { SalesModuleCardsGrid } from '@/features/hatch-learning/components/SalesModuleCardsGrid';
import { RepHomeProgramsSection } from '@/features/home/RepHomeProgramsSection';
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
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import {
  REP_HOME_NAV_LINK,
  REP_HOME_SECTION_DESC,
  REP_HOME_SECTION_EYEBROW,
  REP_HOME_SECTION_TITLE,
  REP_HOME_SELECT_CONTENT,
  REP_HOME_SELECT_ITEM,
  REP_HOME_SELECT_TRIGGER,
} from '@/features/home/repHomePageChrome';

const COMPLETED_STATUS = 'completed';

const SECTION_CLASS = 'w-full shrink-0 scroll-mt-[calc(52px+1.25rem)] sm:scroll-mt-28';

function CourseMapSkeleton({ showHeader = true }: { showHeader?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading course map" className="animate-pulse">
      {showHeader ? (
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="flex min-h-[3.25rem] min-w-0 flex-1 flex-col justify-center gap-2.5">
            <div className="h-5 w-[min(100%,14rem)] rounded-md sn-skeleton" />
            <div className="flex max-w-md items-center gap-3">
              <div className="h-1 min-w-0 flex-1 rounded-full sn-skeleton" />
              <div className="h-3 w-8 shrink-0 rounded sn-skeleton" />
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-y-14 gap-x-4 pt-2 sm:grid-cols-3 sm:gap-y-[3.5rem]">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={cn(
              'h-[180px] rounded-2xl sn-skeleton',
              i === 1 && 'sm:col-start-2',
              i === 2 && 'sm:col-start-3',
            )}
          />
        ))}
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

  const courseDetailPath = (courseId: string) =>
    `/library/courses/${encodeURIComponent(courseId)}`;

  const openCourse = (enrollmentId: string, courseId: string) => {
    selectEnrollment(enrollmentId);
    router.push(courseDetailPath(courseId));
  };

  const viewCourseDetails = (courseId: string) => {
    router.push(courseDetailPath(courseId));
  };

  const sortedModules = useMemo(() => {
    const modules = resolveRepHomeCourseMapModules(learn?.modules, activeEnrollment);
    return [...modules].sort((a, b) => a.order_index - b.order_index);
  }, [learn?.modules, activeEnrollment]);

  /** Only show skeleton on first fetch (no cached data). Background refetch must not flash loading. */
  const showCourseMapLoading =
    coursesQuery.isLoading ||
    Boolean(progressEnrollmentId && progressQuery.isLoading);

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

  if (!authInitialized || !user?.id) return null;

  if (coursesQuery.isError) return null;

  if (coursesQuery.isSuccess && !enrolledCourses.length) {
    return (
      <section id="rep-course-map" className={SECTION_CLASS} aria-label="Course map">
        <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 py-6 sm:px-6')}>
          <p className={REP_HOME_SECTION_EYEBROW}>Module path</p>
          <h2 className={cn(REP_HOME_SECTION_TITLE, 'mt-1')}>No assigned course yet</h2>
          <p className={REP_HOME_SECTION_DESC}>
            When your admin enrolls you in a program, your module path will show here. You can still use the
            Training Hub for practice.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/training" className={REP_HOME_NAV_LINK}>
              Training hub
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
      ? `${completedModules} of ${totalModules} modules · ${courseProgressPct}%`
      : `${courseProgressPct}%`;

  return (
    <section id="rep-course-map" className={SECTION_CLASS} aria-label="Course map">
      <p className={REP_HOME_SECTION_EYEBROW}>Module path</p>

      <div
        className={cn(
          'mt-3 flex flex-col gap-4',
          showCourseSelect && 'lg:flex-row lg:items-start lg:justify-between lg:gap-8',
        )}
      >
        <div className="min-w-0 flex-1 space-y-3">
          {showCourseMapLoading ? (
            <div className="space-y-3 pb-3 animate-pulse">
              <div className="h-5 w-48 max-w-full rounded sn-skeleton" />
              <div className="flex items-center gap-3">
                <div className="h-1.5 min-w-0 flex-1 rounded-full sn-skeleton" />
                <div className="h-4 w-10 shrink-0 rounded sn-skeleton" />
              </div>
            </div>
          ) : (
            <>
              <h2 className={REP_HOME_SECTION_TITLE}>{activeCourseTitle}</h2>
              {learn ? (
                <div className="max-w-lg pb-3">
                  <div className="flex items-center gap-3">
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
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>

        {showCourseSelect && !showCourseMapLoading ? (
          <div className="w-full shrink-0 lg:w-[min(100%,16rem)] lg:max-w-[18rem]">
            <Select value={effectiveEnrollmentId} onValueChange={selectEnrollment}>
              <SelectTrigger aria-label="Choose program" className={REP_HOME_SELECT_TRIGGER}>
                <SelectValue placeholder="Choose a program" />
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
          </div>
        ) : null}
      </div>

      <div className="mt-5 pb-6 sm:mt-6 sm:pb-10">
        {showCourseMapLoading ? (
          <CourseMapSkeleton showHeader={false} />
        ) : !hasModules ? (
          <div
            className={cn(
              ENTERPRISE_SURFACE_PANEL,
              'flex flex-col items-center justify-center gap-3 px-6 py-14 text-center',
            )}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[color:var(--s3)] text-[color:var(--blue)] ring-1 ring-inset ring-white/[0.06]">
              <BookOpen className="h-6 w-6" strokeWidth={1.5} />
            </div>
            <p className="max-w-sm text-[13px] leading-relaxed text-[color:var(--t2)]">
              No published modules for this program yet. Check back when your admin adds content to the path.
            </p>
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

      {enrolledCourses.length > 0 && !showCourseMapLoading ? (
        <RepHomeProgramsSection
          className="pt-2"
          courses={enrolledCourses}
          allCourses={enrolledCourses}
          onOpenCourse={openCourse}
          onViewCourseDetails={viewCourseDetails}
          showViewAllLink
        />
      ) : null}
    </section>
  );
}
