'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { libraryCourseDetailHref, libraryModuleDetailHref } from '@/lib/library/moduleEditorHref';
import { findCourseIdForHatchModule } from '@/lib/library/hatchCoursesForLibrary';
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
  const [resolvedCourseId, setResolvedCourseId] = useState(courseIdFromQuery);
  const [resolvingCourse, setResolvingCourse] = useState(!courseIdFromQuery);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setResolvingCourse(true);
      let courseId = courseIdFromQuery;

      if (!courseId) {
        courseId = (await findCourseIdForHatchModule(moduleId)) ?? '';
      }

      if (cancelled) return;

      if (courseId) {
        setResolvedCourseId(courseId);
        await fetchCourse(courseId);
      } else {
        await fetchCourseWithFallback({ force: true });
        const loaded = useHatchCourseStore.getState().course;
        const parentId =
          loaded?.modules?.some((m) => m.id === moduleId) ? loaded.id : '';
        if (!cancelled && parentId) setResolvedCourseId(parentId);
      }

      if (!cancelled) setResolvingCourse(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [moduleId, courseIdFromQuery, fetchCourse, fetchCourseWithFallback]);

  const parentCourseId = resolvedCourseId || course?.id || '';

  if (loading || !initialized || resolvingCourse) {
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
              parentCourseId
                ? libraryCourseDetailHref(parentCourseId, { moduleId })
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

  const editorCourseId = parentCourseId || course.id;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <AdminModuleView
        moduleId={moduleId}
        courseId={editorCourseId}
        initialBlockId={lessonFromQuery || undefined}
      />
    </div>
  );
}

export default function ModuleEditorPage() {
  return (
    <Suspense fallback={<HatchModuleEditorSkeleton />}>
      <ModuleEditorPageInner />
    </Suspense>
  );
}
