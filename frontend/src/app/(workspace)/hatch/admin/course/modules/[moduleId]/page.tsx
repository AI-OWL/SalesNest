'use client';

import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { libraryCourseDetailHref, libraryModuleDetailHref } from '@/lib/library/moduleEditorHref';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { AdminModuleView } from '@/features/hatch-course/components/AdminModuleView';
import { HatchModuleEditorSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

function ModuleEditorPageInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const moduleId = params.moduleId as string;
  const courseIdFromQuery = searchParams.get('courseId')?.trim() ?? '';
  const lessonFromQuery = searchParams.get('lesson')?.trim() ?? '';

  const { course, loading, initialized, error, fetchCourseWithFallback, fetchCourse } = useHatchCourseStore();

  useEffect(() => {
    void (async () => {
      if (courseIdFromQuery) {
        await fetchCourse(courseIdFromQuery);
      } else {
        await fetchCourseWithFallback({ force: true });
      }
    })();
  }, [moduleId, courseIdFromQuery, fetchCourse, fetchCourseWithFallback]);

  if (loading || !initialized) {
    return <HatchModuleEditorSkeleton />;
  }

  if (!course) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 bg-[color:var(--bg)] px-6 py-16 text-center">
        <p className="max-w-md text-[16px] font-medium leading-snug text-[color:var(--t1)]">
          Hatch course editor needs a draft or active course
        </p>
        <p className="max-w-lg text-[14px] leading-relaxed text-[color:var(--t1)]/[0.62]">
          Library modules open on the module library page. Use Hatch when your org has a course wired to the
          editor.
        </p>
        {error ? (
          <p className="max-w-md text-[13px] text-[color:var(--r)]" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/library"
            className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-2.5 text-[13px] font-semibold text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)]"
          >
            Back to library
          </Link>
          <Link
            href={
              courseIdFromQuery
                ? libraryCourseDetailHref(courseIdFromQuery, { moduleId })
                : libraryModuleDetailHref(moduleId)
            }
            className="rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-2.5 text-[13px] font-semibold text-[color:var(--blue)] transition-colors hover:brightness-110"
          >
            View in library
          </Link>
        </div>
      </div>
    );
  }

  return (
    <AdminModuleView
      moduleId={moduleId}
      courseId={course.id}
      initialBlockId={lessonFromQuery || undefined}
    />
  );
}

export default function ModuleEditorPage() {
  return (
    <Suspense fallback={<HatchModuleEditorSkeleton />}>
      <ModuleEditorPageInner />
    </Suspense>
  );
}
