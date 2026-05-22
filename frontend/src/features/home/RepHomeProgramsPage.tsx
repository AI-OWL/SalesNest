'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { BookOpen, ChevronLeft } from 'lucide-react';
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
  mergeEnrolledCoursesWithLibrary,
} from '@/features/home/repHomeEnrolledCourses';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import {
  REP_HOME_HEADER_EYEBROW,
  REP_HOME_HEADER_SUBTITLE,
  REP_HOME_HEADER_TITLE,
  REP_HOME_NAV_LINK_GHOST,
  REP_HOME_PAGE_COLUMN,
  REP_HOME_PAGE_HEADER,
  REP_HOME_SECTION_TITLE,
} from '@/features/home/repHomePageChrome';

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

  const totalItems = filteredCourses.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / REP_HOME_PROGRAMS_PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const pageCourses = useMemo(() => {
    const start = (safePage - 1) * REP_HOME_PROGRAMS_PAGE_SIZE;
    return filteredCourses.slice(start, start + REP_HOME_PROGRAMS_PAGE_SIZE);
  }, [filteredCourses, safePage]);

  const openCourse = (enrollmentId: string, courseId: string) => {
    if (user?.id) setStoredRepHomeEnrollmentId(user.id, enrollmentId);
    dispatchRepHomeEnrollmentChanged(enrollmentId);
    router.push(`/library/courses/${encodeURIComponent(courseId)}`);
  };

  const pending = coursesQuery.isLoading;

  return (
    <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
      <div className={REP_HOME_PAGE_COLUMN}>
        <header className={REP_HOME_PAGE_HEADER}>
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className={REP_HOME_HEADER_EYEBROW}>My learning</p>
            <h1 className={REP_HOME_HEADER_TITLE}>Your programs</h1>
            <p className={REP_HOME_HEADER_SUBTITLE}>
              Every course you are enrolled in. Open a program for details or switch your active path on the home page.
            </p>
            <Link href="/home" className={cn(REP_HOME_NAV_LINK_GHOST, 'mt-1 w-fit')}>
              <ChevronLeft className="size-3.5" aria-hidden />
              Back to home
            </Link>
          </div>
        </header>

        {pending ? (
          <div aria-busy="true" aria-label="Loading programs">
            <RouteMorphLoading label="Loading programs" variant="embedded" />
          </div>
        ) : coursesQuery.isError ? null : !enrolledCourses.length ? (
          <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 py-6 sm:px-6')}>
            <h2 className={REP_HOME_SECTION_TITLE}>No assigned programs yet</h2>
            <p className="mt-1.5 max-w-md text-[13px] leading-snug text-[color:var(--t2)]">
              When your admin enrolls you in a program, it will appear here.
            </p>
          </div>
        ) : (
          <>
            <div className="inline-flex flex-wrap items-center rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1">
              {(
                [
                  { id: 'all' as const, label: 'All programs' },
                  { id: 'new' as const, label: 'Recently updated' },
                  { id: 'completed' as const, label: 'Completed' },
                  { id: 'left' as const, label: 'In progress' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setCourseFilter(tab.id);
                    setPage(1);
                  }}
                  className={cn(
                    'rounded-[8px] px-3 py-1.5 text-[12px] font-semibold transition-colors',
                    courseFilter === tab.id
                      ? 'bg-[color:var(--blue)] text-white'
                      : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div>
              {filteredCourses.length ? (
                <>
                  <RepHomeCoursesPathGrid
                    courses={pageCourses}
                    allCourses={enrolledCourses}
                    showRoad={false}
                    cardNumberOffset={(safePage - 1) * REP_HOME_PROGRAMS_PAGE_SIZE}
                    onOpenCourse={openCourse}
                  />
                  <LibraryModulePagination
                    page={safePage}
                    totalPages={totalPages}
                    totalItems={totalItems}
                    pageSize={REP_HOME_PROGRAMS_PAGE_SIZE}
                    itemLabel="programs"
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
                    No programs match this filter.
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </HatchLearnDashboardShell>
  );
}
