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
  Layers,
  Play,
} from 'lucide-react';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import { RepHomeCoursesPathGrid } from '@/features/home/RepHomeCoursesPathGrid';
import { LibraryModulePagination } from '@/components/library/LibraryModulePagination';
import { REP_HOME_PROGRAMS_PAGE_SIZE } from '@/features/home/repHomeProgramsConstants';
import { dispatchRepHomeEnrollmentChanged } from '@/features/home/repHomeEnrollmentSync';
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary';
import { hatchLearnModuleHref } from '@/lib/hatch/hatchLearnModuleHref';
import {
  REP_HOME_GC_MS,
  REP_HOME_ENROLLMENTS_STALE_MS,
  REP_HOME_STALE_MS,
  repHomeEnrolledCoursesQueryKey,
  repHomeLibraryCatalogQueryKey,
} from '@/features/home/repHomeQueryKeys';
import { setStoredRepHomeEnrollmentId } from '@/features/home/repHomeQueries';
import { useRepHomeEnrollmentsSync } from '@/features/home/useRepHomeEnrollmentsSync';
import {
  fetchRepHomeEnrolledCourses,
  filterRepHomeCourses,
  isEnrollmentCompleted,
  isEnrollmentPreviousProgram,
  mergeEnrolledCoursesWithLibrary,
  resolveRepHomeProgramModuleCount,
} from '@/features/home/repHomeEnrolledCourses';
import { useAuthStore } from '@/store/authStore';
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { REP_HOME_PRIMARY_BTN } from '@/features/home/repHomePageChrome';
import { AnalyticsNumberBreakdown } from '@/components/analytics/AnalyticsNumberBreakdown';
import {
  buildRepProgramsKpiPanels,
  type RepProgramsKpiId,
} from '@/features/home/repProgramsKpiPanels';

const NAV_LINK_GHOST = cn(
  'inline-flex h-8 items-center rounded-lg px-3 text-sn-xs font-semibold text-[color:var(--t2)]',
  'transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]',
);

/** Matches `/hatch/learn/analytics` KPI tiles. */
const KPI_TILE = cn(
  'isolate flex min-h-[132px] min-w-0 flex-col overflow-hidden',
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
  'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
  'transition-[transform,border-color,box-shadow] duration-200',
  'motion-safe:hover:-translate-y-px',
  'hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
);

type ProgramFilter = 'all' | 'new' | 'completed' | 'left';

export function RepHomeProgramsPage() {
  const router = useRouter();
  const { user, initialized: authInitialized } = useAuthStore();
  useRepHomeEnrollmentsSync();
  const [courseFilter, setCourseFilter] = useState<ProgramFilter>('all');
  const [page, setPage] = useState(1);

  const coursesQuery = useQuery({
    queryKey: repHomeEnrolledCoursesQueryKey(user?.id),
    queryFn: fetchRepHomeEnrolledCourses,
    enabled: Boolean(user?.id && authInitialized),
    staleTime: REP_HOME_ENROLLMENTS_STALE_MS,
    gcTime: REP_HOME_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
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

  const filteredCourses = useMemo(
    () => filterRepHomeCourses(enrolledCourses, courseFilter),
    [enrolledCourses, courseFilter],
  );

  const summary = useMemo(() => {
    const completed = enrolledCourses.filter((c) => isEnrollmentCompleted(c)).length;
    const inProgress = enrolledCourses.filter(
      (c) => !isEnrollmentCompleted(c) && !isEnrollmentPreviousProgram(c),
    ).length;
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

  const [openKpi, setOpenKpi] = useState<RepProgramsKpiId | null>(null);
  const kpiPanels = useMemo(() => buildRepProgramsKpiPanels(enrolledCourses), [enrolledCourses]);

  const courseKpis = useMemo(
    () => [
      {
        id: 'total' as const,
        name: 'Total courses',
        value: String(summary.total),
        change:
          summary.total === 0
            ? 'No enrollments yet'
            : summary.total === 1
              ? '1 enrolled program'
              : `${summary.total} enrolled programs`,
        Icon: BookOpen,
        iconShell: REP_KPI_ICON_SHELL.sky,
      },
      {
        id: 'inProgress' as const,
        name: 'In progress',
        value: String(summary.inProgress),
        change:
          summary.inProgress === 0
            ? 'All caught up'
            : summary.inProgress === 1
              ? '1 active program'
              : `${summary.inProgress} active programs`,
        Icon: Clock,
        iconShell: REP_KPI_ICON_SHELL.violet,
      },
      {
        id: 'completed' as const,
        name: 'Completed',
        value: String(summary.completed),
        change:
          summary.completed === 0
            ? 'None finished yet'
            : summary.completed === 1
              ? '1 program done'
              : `${summary.completed} programs done`,
        Icon: CheckCircle2,
        iconShell: REP_KPI_ICON_SHELL.blue,
      },
      {
        id: 'modules' as const,
        name: 'Modules',
        value: String(summary.modules),
        change:
          summary.modules === 0
            ? 'Modules appear when enrolled'
            : summary.modules === 1
              ? '1 module in path'
              : `${summary.modules} modules in paths`,
        Icon: Layers,
        iconShell: REP_KPI_ICON_SHELL.orange,
      },
    ],
    [summary],
  );

  const selectEnrollment = (enrollmentId: string) => {
    if (user?.id) setStoredRepHomeEnrollmentId(user.id, enrollmentId);
    dispatchRepHomeEnrollmentChanged(enrollmentId);
  };

  const learnCourse = (enrollmentId: string, courseId: string, moduleId: string) => {
    selectEnrollment(enrollmentId);
    router.push(
      hatchLearnModuleHref(moduleId, { courseId, enrollmentId }),
    );
  };

  const pending = coursesQuery.isLoading && !coursesQuery.isFetched;

  return (
    <HatchLearnDashboardShell>
      <div className="sn-dashboard-readable w-full space-y-8">
        {pending ? (
          <RouteMorphLoading label="Loading your courses" variant="embedded" />
        ) : (
          <>
        <RepPageHeader
          roleLabel="Programs"
          pageTitle="Courses"
          subtitle="View your assigned training and track your progress."
        />

        {coursesQuery.isError ? (
          <section
            className={cn(ENTERPRISE_SURFACE_PANEL, 'px-6 py-10 text-center')}
            role="alert"
          >
            <p className="text-sn-base font-semibold text-[color:var(--t1)]">Could not load your courses</p>
            <p className="mt-2 text-sn-sm text-[color:var(--t2)]">
              Check your connection and try again.
            </p>
            <button
              type="button"
              onClick={() => void coursesQuery.refetch()}
              className={cn(NAV_LINK_GHOST, 'mt-4')}
            >
              Retry
            </button>
          </section>
        ) : !enrolledCourses.length ? (
          <section
            className={cn(
              ENTERPRISE_SURFACE_PANEL,
              'relative overflow-hidden border-[color:var(--bb)] bg-[color:var(--blue)]/[0.06] px-6 py-12 sm:px-10 sm:py-16',
            )}
            aria-label="No assigned courses"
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
              <p className="mt-5 text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
                Getting started
              </p>
              <h2 className="mt-1.5 text-[clamp(1.125rem,2.4vw,1.35rem)] font-semibold leading-snug tracking-[-0.03em] text-[color:var(--t1)]">
                No assigned courses yet
              </h2>
              <p className="mt-3 max-w-[42ch] text-sn-base leading-relaxed text-[color:var(--t2)]">
                Waiting for your admin to add you? No worries! Your lessons will show up here soon. In the meantime, go
                push some buttons and practice in the Training Hub.
              </p>
              <Link href="/training" className={cn(REP_HOME_PRIMARY_BTN, 'mt-7 h-9 px-4')}>
                <Play className="size-3.5" aria-hidden />
                Open Training Hub
                <ChevronRight className="size-3.5 opacity-90" aria-hidden />
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* ── Summary KPIs (analytics shell) ───────────────────────── */}
            <section aria-label="Course summary">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
                {courseKpis.map((item) => {
                  const Icon = item.Icon;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setOpenKpi(item.id)}
                      className={cn(KPI_TILE, 'text-left')}
                    >
                      <div className="flex flex-1 flex-col justify-between gap-3 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <dt className="min-w-0 flex-1 text-sn-sm font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">
                            {item.name}
                          </dt>
                          <div
                            className={cn(
                              'flex size-9 shrink-0 items-center justify-center rounded-xl',
                              item.iconShell,
                            )}
                            aria-hidden
                          >
                            <Icon className="size-[18px]" strokeWidth={2} />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <dd className="text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-[1.05] tracking-[-0.045em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
                            {item.value}
                          </dd>
                          <span className="inline-flex shrink-0 items-center rounded-full bg-white/[0.06] px-2.5 py-1 text-sn-xs font-semibold text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]">
                            {item.change}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </dl>
              <AnalyticsNumberBreakdown
                open={openKpi != null}
                onClose={() => setOpenKpi(null)}
                panel={openKpi ? kpiPanels[openKpi] : null}
              />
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
                        'inline-flex h-8 items-center rounded-full border px-3.5 text-sn-xs font-semibold transition-[border-color,background-color,color,box-shadow] duration-150',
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
              <p className="shrink-0 text-sn-xs tabular-nums text-[color:var(--t2)]">
                {totalItems} course{totalItems === 1 ? '' : 's'}
              </p>
            </div>

            {/* ── Course grid ──────────────────────────────────────────── */}
            <section id="programs-course-catalog" aria-label="Course catalog">
              {filteredCourses.length ? (
                <>
                  <RepHomeCoursesPathGrid
                    courses={pageCourses}
                    showRoad={false}
                    cardNumberOffset={(safePage - 1) * REP_HOME_PROGRAMS_PAGE_SIZE}
                    onLearnCourse={learnCourse}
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
                  <p className="max-w-sm text-sn-sm leading-relaxed text-[color:var(--t2)]">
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
          </>
        )}
      </div>
    </HatchLearnDashboardShell>
  );
}
