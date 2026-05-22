'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Home,
  Layers,
  Play,
} from 'lucide-react';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { RepHomeCoursesPathGrid } from '@/features/home/RepHomeCoursesPathGrid';
import { LibraryModulePagination } from '@/components/library/LibraryModulePagination';
import { REP_HOME_PROGRAMS_PAGE_SIZE } from '@/features/home/repHomeProgramsConstants';
import { dispatchRepHomeEnrollmentChanged } from '@/features/home/repHomeEnrollmentSync';
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary';
import { REP_HOME_STALE_MS, repHomeEnrolledCoursesQueryKey, setStoredRepHomeEnrollmentId } from '@/features/home/repHomeQueries';
import { REP_HOME_GC_MS, repHomeLibraryCatalogQueryKey } from '@/features/home/repHomeQueryKeys';
import {
  fetchRepHomeEnrolledCourses,
  filterRepHomeCourses,
  isEnrollmentCompleted,
  mergeEnrolledCoursesWithLibrary,
  resolveRepHomeProgramModuleCount,
} from '@/features/home/repHomeEnrolledCourses';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

const NAV_LINK = cn(
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3',
  'text-[12px] font-semibold text-[color:var(--t1)] transition-colors',
  'hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
);

const NAV_LINK_GHOST = cn(
  'inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)]',
  'transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]',
);

const KPI_TILE = cn(
  'isolate flex min-h-[132px] min-w-0 flex-col overflow-hidden',
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
  'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
);

type ProgramFilter = 'all' | 'new' | 'completed' | 'left';

export function RepHomeProgramsPage() {
  const router = useRouter();
  const { user, initialized: authInitialized } = useAuthStore();
  const [courseFilter, setCourseFilter] = useState<ProgramFilter>('all');
  const [page, setPage] = useState(1);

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

  const filteredCourses = useMemo(
    () => filterRepHomeCourses(enrolledCourses, courseFilter),
    [enrolledCourses, courseFilter],
  );

  const summary = useMemo(() => {
    const completed = enrolledCourses.filter((c) =>
      isEnrollmentCompleted(c.enrollmentStatus),
    ).length;
    const inProgress = enrolledCourses.length - completed;
    const modules = enrolledCourses.reduce(
      (sum, row) => sum + resolveRepHomeProgramModuleCount(row),
      0,
    );
    return { total: enrolledCourses.length, completed, inProgress, modules };
  }, [enrolledCourses]);

  const totalItems = filteredCourses.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / REP_HOME_PROGRAMS_PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const pageCourses = useMemo(() => {
    const start = (safePage - 1) * REP_HOME_PROGRAMS_PAGE_SIZE;
    return filteredCourses.slice(start, start + REP_HOME_PROGRAMS_PAGE_SIZE);
  }, [filteredCourses, safePage]);

  const courseDetailPath = (courseId: string) =>
    `/library/courses/${encodeURIComponent(courseId)}`;

  const openCourse = (enrollmentId: string, courseId: string) => {
    if (user?.id) setStoredRepHomeEnrollmentId(user.id, enrollmentId);
    dispatchRepHomeEnrollmentChanged(enrollmentId);
    router.push(courseDetailPath(courseId));
  };

  const viewCourseDetails = (courseId: string) => {
    router.push(courseDetailPath(courseId));
  };

  const pending = coursesQuery.isLoading;

  return (
    <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
      <div className="sn-dashboard-readable w-full space-y-8">
        {/* ── Header (analytics pattern) ─────────────────────────────── */}
        <header className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-7 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
              {summary.total > 0
                ? `${summary.total} enrolled program${summary.total === 1 ? '' : 's'}`
                : 'My learning'}
            </p>
            <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
              Your courses
            </h1>
            <p className="max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">
              Every program you are assigned to. Open any card for the full course overview, curriculum, and
              module progress.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link href="/home" className={NAV_LINK}>
                <Home className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                Home
                <ChevronRight className="size-3.5 text-[color:var(--t2)]" aria-hidden />
              </Link>
              <Link href="/training" className={NAV_LINK_GHOST}>
                Practice hub
              </Link>
              <Link href="/hatch/learn/analytics" className={NAV_LINK_GHOST}>
                Analytics
              </Link>
            </div>
          </div>

          <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:items-end sm:text-right">
            <p className="text-[clamp(2rem,4vw,2.75rem)] font-bold leading-none tracking-[-0.04em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
              {summary.inProgress}
            </p>
            <p className="text-[11px] font-medium text-[color:var(--t2)]">in progress</p>
            {summary.completed > 0 ? (
              <p className="text-[12px] font-semibold text-[color:var(--g)]">
                {summary.completed} completed
              </p>
            ) : null}
          </div>
        </header>

        {pending ? (
          <div aria-busy="true" aria-label="Loading courses">
            <RouteMorphLoading label="Loading courses" variant="embedded" />
          </div>
        ) : coursesQuery.isError ? null : !enrolledCourses.length ? (
          <section
            className={cn(
              ENTERPRISE_SURFACE_PANEL,
              'border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-5 py-6 sm:px-6',
            )}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
              Getting started
            </p>
            <h2 className="mt-1 text-[16px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
              No assigned courses yet
            </h2>
            <p className="mt-2 max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
              When your admin enrolls you in a program, it will appear here. You can still practice in the
              Training Hub while you wait.
            </p>
            <Link href="/training" className={cn(NAV_LINK, 'mt-4 inline-flex')}>
              <Play className="size-3.5 text-[color:var(--blue)]" aria-hidden />
              Practice hub
              <ChevronRight className="size-3.5 text-[color:var(--t2)]" aria-hidden />
            </Link>
          </section>
        ) : (
          <>
            {/* ── Summary KPIs ─────────────────────────────────────────── */}
            <section aria-label="Course summary">
              <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  {
                    label: 'Total courses',
                    value: String(summary.total),
                    Icon: BookOpen,
                    iconShell: 'bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20',
                  },
                  {
                    label: 'In progress',
                    value: String(summary.inProgress),
                    Icon: Clock,
                    iconShell: 'bg-violet-500/10 text-violet-200 ring-1 ring-inset ring-violet-500/25',
                  },
                  {
                    label: 'Completed',
                    value: String(summary.completed),
                    Icon: CheckCircle2,
                    iconShell: 'bg-emerald-500/10 text-emerald-300 ring-1 ring-inset ring-emerald-500/20',
                  },
                  {
                    label: 'Modules',
                    value: String(summary.modules),
                    Icon: Layers,
                    iconShell: 'bg-orange-500/10 text-orange-200 ring-1 ring-inset ring-orange-400/25',
                  },
                ].map(({ label, value, Icon, iconShell }) => (
                  <article key={label} className={KPI_TILE}>
                    <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <dt className="text-[12px] font-medium leading-snug text-[color:var(--t2)]">
                          {label}
                        </dt>
                        <div
                          className={cn(
                            'flex size-8 shrink-0 items-center justify-center rounded-lg',
                            iconShell,
                          )}
                          aria-hidden
                        >
                          <Icon className="size-4" strokeWidth={2} />
                        </div>
                      </div>
                      <dd className="text-[clamp(1.5rem,3vw,1.875rem)] font-semibold leading-none tracking-[-0.04em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
                        {value}
                      </dd>
                    </div>
                  </article>
                ))}
              </dl>
            </section>

            {/* ── Filter pills ───────────────────────────────────────────── */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="Filter courses"
              >
                {(
                  [
                    { id: 'all' as const, label: 'All' },
                    { id: 'left' as const, label: 'In progress' },
                    { id: 'completed' as const, label: 'Completed' },
                    { id: 'new' as const, label: 'Recently updated' },
                  ] as const
                ).map((tab) => {
                  const active = courseFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setCourseFilter(tab.id);
                        setPage(1);
                      }}
                      className={cn(
                        'inline-flex h-8 items-center rounded-full border px-3.5 text-[12px] font-semibold transition-[border-color,background-color,color,box-shadow] duration-150',
                        active
                          ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/14 text-[color:var(--blue)] shadow-[0_0_0_1px_color-mix(in_oklab,var(--blue)_25%,transparent)]'
                          : 'border-[color:var(--line2)] bg-[color:var(--s2)]/90 text-[color:var(--t2)] hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <p className="shrink-0 text-[12px] tabular-nums text-[color:var(--t3)]">
                {totalItems} course{totalItems === 1 ? '' : 's'}
              </p>
            </div>

            {/* ── Course grid ──────────────────────────────────────────── */}
            <section aria-label="Course catalog">
              {filteredCourses.length ? (
                <>
                  <RepHomeCoursesPathGrid
                    courses={pageCourses}
                    allCourses={enrolledCourses}
                    showRoad={false}
                    cardNumberOffset={(safePage - 1) * REP_HOME_PROGRAMS_PAGE_SIZE}
                    onOpenCourse={openCourse}
                    onViewCourseDetails={viewCourseDetails}
                  />
                  <LibraryModulePagination
                    page={safePage}
                    totalPages={totalPages}
                    totalItems={totalItems}
                    pageSize={REP_HOME_PROGRAMS_PAGE_SIZE}
                    itemLabel="courses"
                    onPageChange={setPage}
                  />
                </>
              ) : (
                <div
                  className={cn(
                    ENTERPRISE_SURFACE_PANEL,
                    'flex flex-col items-center justify-center gap-3 px-6 py-14 text-center',
                  )}
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[color:var(--s3)] text-[color:var(--blue)]">
                    <BookOpen className="h-6 w-6" strokeWidth={1.5} />
                  </div>
                  <p className="max-w-sm text-[13px] leading-relaxed text-[color:var(--t2)]">
                    No courses match this filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCourseFilter('all')}
                    className={NAV_LINK_GHOST}
                  >
                    Show all courses
                  </button>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </HatchLearnDashboardShell>
  );
}
