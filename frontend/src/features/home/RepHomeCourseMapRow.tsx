'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import { RepHomeCoursesPathGrid } from '@/features/home/RepHomeCoursesPathGrid';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { dispatchRepHomeEnrollmentChanged } from '@/features/home/repHomeEnrollmentSync';
import { REP_HOME_STALE_MS, repHomeEnrolledCoursesQueryKey } from '@/features/home/repHomeQueryKeys';
import { setStoredRepHomeEnrollmentId } from '@/features/home/repHomeQueries';
import {
  fetchRepHomeEnrolledCourses,
  filterRepHomeCourses,
  isEnrollmentCompleted,
} from '@/features/home/repHomeEnrolledCourses';

const SECTION_CLASS =
  'mx-auto w-full max-w-[min(100%,72rem)] shrink-0 scroll-mt-[calc(52px+1.25rem)] px-6 pb-10 pt-8 sm:px-8 sm:pt-10 sm:scroll-mt-28';

function CourseMapSkeleton({ tall = false }: { tall?: boolean }) {
  return (
    <Skeleton
      className={cn(
        'mx-auto w-full rounded-2xl bg-[color:var(--s2)]/90',
        tall ? 'h-[min(360px,50vh)] max-w-[1080px]' : 'h-[min(220px,38vh)]',
      )}
      aria-busy="true"
      aria-label="Loading course map"
    />
  );
}

type CourseFilter = 'all' | 'new' | 'completed' | 'left';

export function RepHomeCourseMapRow() {
  const router = useRouter();
  const { user, initialized: authInitialized } = useAuthStore();
  const [courseFilter, setCourseFilter] = useState<CourseFilter>('all');

  const coursesQuery = useQuery({
    queryKey: repHomeEnrolledCoursesQueryKey(user?.id),
    queryFn: fetchRepHomeEnrolledCourses,
    enabled: Boolean(user?.id && authInitialized),
    staleTime: REP_HOME_STALE_MS,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  const enrolledCourses = useMemo(
    () => coursesQuery.data ?? [],
    [coursesQuery.data],
  );

  const filteredCourses = useMemo(
    () => filterRepHomeCourses(enrolledCourses, courseFilter),
    [enrolledCourses, courseFilter],
  );

  const openCourse = (enrollmentId: string, courseId: string) => {
    if (user?.id) setStoredRepHomeEnrollmentId(user.id, enrollmentId);
    dispatchRepHomeEnrollmentChanged(enrollmentId);
    router.push(`/library/courses/${encodeURIComponent(courseId)}`);
  };

  if (!authInitialized || !user?.id) {
    return (
      <section id="rep-course-map" className={SECTION_CLASS} aria-label="Your courses">
        <CourseMapSkeleton />
      </section>
    );
  }

  if (coursesQuery.isError) return null;

  if (coursesQuery.isSuccess && !enrolledCourses.length) {
    return (
      <section id="rep-course-map" className={SECTION_CLASS} aria-label="Your courses">
        <div
          className={cn(
            'rounded-2xl bg-[color:var(--s2)] p-6 sm:p-8',
            'ring-1 ring-inset ring-white/[0.09]',
            'shadow-[0_1px_0_0_rgba(255,255,255,0.06)_inset,0_12px_40px_-16px_rgba(0,0,0,0.55)]',
          )}
        >
          <h2 className="text-[1.0625rem] font-semibold tracking-[-0.022em] text-[color:var(--t1)] sm:text-[1.125rem]">
            No assigned course yet
          </h2>
          <p className="mt-2 max-w-md text-[13px] leading-relaxed text-[color:var(--t2)]">
            When your admin enrolls you in a program, it will appear here as a course card. Open any program to
            see its modules and lessons.
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link
              href="/training"
              className="inline-flex h-11 items-center justify-center rounded-xl bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
            >
              Training hub
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="rep-course-map" className={SECTION_CLASS} aria-label="Your courses">
      <div className="mb-5">
        <h2 className="text-[1.0625rem] font-semibold tracking-[-0.022em] text-[color:var(--t1)] sm:text-[1.125rem]">
          Your programs
        </h2>
        <p className="mt-2.5 max-w-xl text-[13px] leading-relaxed text-[color:var(--t2)]">
          Pick up where you left off, or open any program to see your modules and lessons.
        </p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all' as const, label: 'Course map' },
            { id: 'new' as const, label: 'Recently updated' },
            { id: 'completed' as const, label: 'Completed' },
            { id: 'left' as const, label: 'In progress' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCourseFilter(tab.id)}
            className={cn(
              'rounded-full border px-3.5 py-2 text-[11px] font-semibold transition-colors',
              courseFilter === tab.id
                ? 'border-[color:var(--blue)]/50 bg-[color:var(--s3)] text-[color:var(--t1)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]'
                : 'border-[color:var(--line2)] bg-transparent text-[color:var(--t2)] hover:border-white/[0.14] hover:text-[color:var(--t1)]',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="pt-10 sm:pt-12">
        {coursesQuery.isLoading ? (
          <CourseMapSkeleton tall />
        ) : filteredCourses.length ? (
          <RepHomeCoursesPathGrid
            courses={filteredCourses}
            allCourses={enrolledCourses}
            showRoad={courseFilter === 'all'}
            onOpenCourse={openCourse}
          />
        ) : (
          <div
            className={cn(
              'flex flex-col items-center justify-center gap-3 rounded-2xl px-6 py-14 text-center',
              'bg-[color:var(--s2)] ring-1 ring-inset ring-white/[0.08]',
            )}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[color:var(--s3)] text-[color:var(--blue)] ring-1 ring-inset ring-white/[0.06]">
              <BookOpen className="h-6 w-6" strokeWidth={1.5} />
            </div>
            <p className="max-w-sm text-[13px] leading-relaxed text-[color:var(--t2)]">
              No courses match this filter.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
