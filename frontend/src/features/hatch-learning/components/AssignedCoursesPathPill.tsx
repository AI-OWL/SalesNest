'use client';

import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { MyEnrollmentSummary } from '@/features/hatch-learning/api';

type Props = {
  courses: MyEnrollmentSummary[];
  currentCourseId: string;
  pathLabel?: string;
  className?: string;
  /** Defaults to `/hatch/learn/courses/:id`. Use e.g. `?course_id=` for the learn hub. */
  getCourseHref?: (courseId: string) => string;
};

/**
 * Udemy-style path pill: "Course 2 of 4" with links to each assigned course.
 */
export function AssignedCoursesPathPill({
  courses,
  currentCourseId,
  pathLabel = 'Your assigned courses',
  className,
  getCourseHref = (id) => `/hatch/learn/courses/${id}`,
}: Props) {
  if (!courses.length) return null;

  const idx = courses.findIndex((c) => c.course_id === currentCourseId);
  const position = idx >= 0 ? idx + 1 : 1;
  const total = courses.length;

  return (
    <div
      className={cn(
        'inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-1 rounded-full border border-[color:var(--line2)] px-3 py-1.5 text-left',
        'bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s2))] text-[12px] font-medium text-[color:var(--t1)] shadow-sm',
        className,
      )}
    >
      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
      <span className="shrink-0 text-[color:var(--t2)]">
        Course {position}/{total} of
      </span>
      <span className="min-w-0 font-semibold text-[color:var(--blue)] underline underline-offset-2">
        {pathLabel}
      </span>
      <span className="flex min-w-0 basis-full flex-wrap items-center gap-x-1 gap-y-1 text-[11.5px] text-[color:var(--t2)] sm:basis-auto">
        {courses.map((c, i) => (
          <span key={c.course_id} className="inline-flex min-w-0 items-center gap-x-1">
            {i > 0 ? <span className="text-[color:var(--t3)]">·</span> : null}
            <Link
              href={getCourseHref(c.course_id)}
              className={cn(
                'truncate font-medium transition-colors hover:text-[color:var(--t1)]',
                c.course_id === currentCourseId
                  ? 'text-[color:var(--t1)]'
                  : 'text-[color:var(--blue)] hover:underline',
              )}
            >
              {c.course_title}
            </Link>
          </span>
        ))}
      </span>
    </div>
  );
}
