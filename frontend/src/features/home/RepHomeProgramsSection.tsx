'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { RepHomeCoursesPathGrid } from '@/features/home/RepHomeCoursesPathGrid';
import { LibraryModulePagination } from '@/components/library/LibraryModulePagination';
import {
  REP_HOME_PROGRAMS_PATH,
  REP_HOME_PROGRAMS_PREVIEW_PAGE_SIZE,
} from '@/features/home/repHomeProgramsConstants';
import type { RepHomeEnrolledCourse } from '@/features/home/repHomeEnrolledCourses';
import {
  REP_HOME_NAV_LINK,
  REP_HOME_SECTION_DESC,
  REP_HOME_SECTION_EYEBROW,
  REP_HOME_SECTION_TITLE,
} from '@/features/home/repHomePageChrome';
import { cn } from '@/lib/utils';

export type RepHomeProgramsSectionProps = {
  courses: RepHomeEnrolledCourse[];
  allCourses: RepHomeEnrolledCourse[];
  onLearnCourse: (enrollmentId: string, courseId: string, moduleId: string) => void;
  onViewCourseDetails: (courseId: string) => void;
  pageSize?: number;
  /** Show “View all programs” when more than one page of results. */
  showViewAllLink?: boolean;
  className?: string;
};

export function RepHomeProgramsSection({
  courses,
  allCourses,
  onLearnCourse,
  onViewCourseDetails,
  pageSize = REP_HOME_PROGRAMS_PREVIEW_PAGE_SIZE,
  showViewAllLink = true,
  className,
}: RepHomeProgramsSectionProps) {
  const [page, setPage] = useState(1);

  const totalItems = courses.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  useEffect(() => {
    setPage((p) => Math.min(Math.max(1, p), totalPages));
  }, [totalPages, totalItems]);

  const pageCourses = useMemo(() => {
    const start = (page - 1) * pageSize;
    return courses.slice(start, start + pageSize);
  }, [courses, page, pageSize]);

  const cardNumberOffset = (page - 1) * pageSize;
  const hasViewAll = showViewAllLink && totalItems > 0;

  if (!totalItems) return null;

  return (
    <div className={cn(className)}>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className={REP_HOME_SECTION_EYEBROW}>Programs</p>
          <h3 className={cn(REP_HOME_SECTION_TITLE, 'mt-1')}>Your programs</h3>
          <p className={REP_HOME_SECTION_DESC}>
            Start or continue learning, or open a program for the full overview.
          </p>
        </div>
        {hasViewAll ? (
          <Link href={REP_HOME_PROGRAMS_PATH} className={cn(REP_HOME_NAV_LINK, 'shrink-0 self-start')}>
            View all programs
            <ChevronRight className="size-3.5 text-[color:var(--t2)]" aria-hidden />
          </Link>
        ) : null}
      </div>

      <RepHomeCoursesPathGrid
        courses={pageCourses}
        allCourses={allCourses}
        showRoad={false}
        cardNumberOffset={cardNumberOffset}
        onLearnCourse={onLearnCourse}
        onViewCourseDetails={onViewCourseDetails}
      />

      <LibraryModulePagination
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        pageSize={pageSize}
        itemLabel="programs"
        onPageChange={setPage}
      />
    </div>
  );
}
