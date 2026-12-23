'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/authStore';
import { useHatchCourseRoomsStore } from '@/store/hatchCourseRoomsStore';
import { ModuleRoom } from '@/features/hatch-course-rooms';
import type { Course, Module } from '@/features/hatch-course-rooms/types';
import { HatchLearnModuleRoomSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import {
  buildLibraryLearnerPreviewHref,
  fetchLibraryPreviewModule,
  libraryLearnerPreviewBackHref,
  parseLibraryLearnerPreviewSearchParams,
} from '@/lib/hatch/libraryLearnerPreview';
import { getEnrollment } from '@/features/hatch-learning/api';
import { hatchLearnModuleHref } from '@/lib/hatch/hatchLearnModuleHref';
import { clearModuleAssessmentSessionId } from '@/features/hatch-course-rooms/progressStorage';
import { CoursePlayer } from '@/components/course/CoursePlayer';
import { authFetch } from '@/lib/api/authFetch';

const MODULE_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isLearnerModuleId(id: string | null | undefined): id is string {
  return Boolean(id && MODULE_ID_RE.test(id.trim()));
}

function ModuleLearningInner() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const role = useAuthStore((s) => s.role);
  const moduleId = params.moduleId as string;

  const preview = useMemo(
    () => parseLibraryLearnerPreviewSearchParams(searchParams),
    [searchParams],
  );

  const initialBlockId = preview.blockId;

  const enrollmentStore = useHatchCourseRoomsStore();
  const {
    course: enrollmentCourse,
    currentModule: enrollmentModule,
    moduleLoading: enrollmentModuleLoading,
    loading: enrollmentCourseLoading,
    initialized: enrollmentInitialized,
    error: enrollmentError,
    fetchCourse,
    fetchModule,
    completeModule,
    setJustCompletedModuleId,
    reset: resetEnrollmentStore,
  } = enrollmentStore;

  const [previewCourse, setPreviewCourse] = useState<Course | null>(null);
  const [previewModule, setPreviewModule] = useState<Module | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [engineBlueprint, setEngineBlueprint] = useState<unknown>(null);
  const [engineChecked, setEngineChecked] = useState(false);

  const courseHubHref =
    role === 'salesrep' ? '/home#rep-course-map' : '/hatch/learn/training';

  const previewBackHref = useMemo(() => {
    if (!preview.isLibraryPreview || !preview.courseId) return null;
    return libraryLearnerPreviewBackHref({
      courseId: preview.courseId,
      moduleId,
      returnTo: preview.returnTo,
    });
  }, [preview, moduleId]);

  const loadLibraryPreview = useCallback(async () => {
    const courseId = preview.courseId;
    if (!courseId) return;
    setPreviewLoading(true);
    setPreviewError(null);
    const result = await fetchLibraryPreviewModule(courseId, moduleId);
    if ('error' in result) {
      setPreviewError(result.error);
      setPreviewCourse(null);
      setPreviewModule(null);
    } else {
      setPreviewCourse(result.course);
      setPreviewModule(result.module);
    }
    setPreviewLoading(false);
  }, [preview.courseId, moduleId]);

  useEffect(() => {
    if (!preview.isLibraryPreview || !preview.courseId) return;
    resetEnrollmentStore();
    void loadLibraryPreview();
  }, [preview.isLibraryPreview, preview.courseId, loadLibraryPreview, resetEnrollmentStore]);

  useEffect(() => {
    if (preview.isLibraryPreview) return;
    void fetchCourse({
      courseId: searchParams.get('course_id'),
      enrollmentId: searchParams.get('enrollment_id'),
    });
  }, [preview.isLibraryPreview, fetchCourse, searchParams]);

  useEffect(() => {
    if (preview.isLibraryPreview) return;
    const isCurrentModuleReady =
      enrollmentModule?.id === moduleId && Array.isArray(enrollmentModule.blocks);
    if (moduleId && !isCurrentModuleReady) {
      void fetchModule(moduleId);
    }
  }, [preview.isLibraryPreview, moduleId, fetchModule, enrollmentModule]);

  const handleBack = useCallback(() => {
    if (previewBackHref) {
      router.push(previewBackHref);
      return;
    }
    router.push(courseHubHref);
  }, [router, previewBackHref, courseHubHref]);

  // Enrollment-backed course list is authoritative once loaded (we no longer invent
  // a one-module stub). Unknown position → prefer Next; otherwise follow the list.
  const moduleIndex = useMemo(() => {
    const course = preview.isLibraryPreview ? previewCourse : enrollmentCourse;
    const modules = course?.modules;
    if (!modules?.length) return -1;
    return modules.findIndex((m) => m.id === moduleId);
  }, [preview.isLibraryPreview, previewCourse, enrollmentCourse, moduleId]);

  const nextModuleId = useMemo(() => {
    const course = preview.isLibraryPreview ? previewCourse : enrollmentCourse;
    if (moduleIndex < 0 || !course?.modules) return null;
    return course.modules[moduleIndex + 1]?.id ?? null;
  }, [preview.isLibraryPreview, previewCourse, enrollmentCourse, moduleIndex]);

  const hasNextModule = moduleIndex < 0 ? true : Boolean(nextModuleId);

  const handleCompleteModule = useCallback(async () => {
    if (preview.isLibraryPreview && previewBackHref) {
      router.push(previewBackHref);
      return;
    }

    setCompleteError(null);

    const scopedCourseId =
      searchParams.get('course_id') || enrollmentCourse?.id || preview.courseId || '';
    const courseQ = scopedCourseId
      ? `?course_id=${encodeURIComponent(scopedCourseId)}`
      : '';

    const out = await completeModule(moduleId);
    if (!out.ok) {
      setCompleteError(out.error);
      return;
    }

    setJustCompletedModuleId(moduleId);
    clearModuleAssessmentSessionId(moduleId);

    // Course finished — celebrate / graduate; do not invent a next module from stale lists.
    if (out.courseCompleted) {
      router.push(`/hatch/learn/complete${courseQ}`);
      return;
    }

    let resolvedNextModuleId = out.nextModuleId ?? nextModuleId;

    // Course list in the store can be incomplete — resolve next from enrollment.
    if (!resolvedNextModuleId) {
      const enr = await getEnrollment({
        courseId: scopedCourseId || undefined,
        enrollmentId: searchParams.get('enrollment_id'),
      });
      const mods = [...(enr.data?.modules ?? [])].sort(
        (a, b) => a.order_index - b.order_index,
      );
      const i = mods.findIndex((m) => m.id === moduleId);
      resolvedNextModuleId = i >= 0 ? (mods[i + 1]?.id ?? null) : null;
    }

    if (
      isLearnerModuleId(resolvedNextModuleId) &&
      resolvedNextModuleId !== moduleId
    ) {
      router.push(
        hatchLearnModuleHref(resolvedNextModuleId, {
          courseId: scopedCourseId || null,
          enrollmentId: searchParams.get('enrollment_id'),
        }),
      );
      return;
    }

    router.push(courseHubHref);
  }, [
    preview.isLibraryPreview,
    previewBackHref,
    preview.courseId,
    moduleId,
    nextModuleId,
    completeModule,
    setJustCompletedModuleId,
    router,
    courseHubHref,
    searchParams,
    enrollmentCourse?.id,
  ]);

  const loading = preview.isLibraryPreview
    ? previewLoading
    : enrollmentModuleLoading || enrollmentCourseLoading || !enrollmentInitialized;
  const error = preview.isLibraryPreview ? previewError : enrollmentError;
  const course = preview.isLibraryPreview ? previewCourse : enrollmentCourse;
  const currentModule = preview.isLibraryPreview ? previewModule : enrollmentModule;

  useEffect(() => {
    const courseId = course?.id;
    if (!courseId) return;
    setEngineChecked(false);
    void authFetch(`/api/courses/${encodeURIComponent(courseId)}/blueprint`)
      .then((res) => {
        setEngineBlueprint(res.data ?? null);
      })
      .finally(() => setEngineChecked(true));
  }, [course?.id]);

  if (loading || (course?.id && !engineChecked)) {
    return <HatchLearnModuleRoomSkeleton />;
  }

  if (error) {
    const locked = !preview.isLibraryPreview && error.toLowerCase().includes('previous section');
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-lg border border-destructive/20 bg-destructive/5 p-6 text-center">
        <p className="text-destructive">{error}</p>
        {preview.isLibraryPreview && previewBackHref ? (
          <Link
            href={previewBackHref}
            className="text-sm font-medium text-primary underline"
          >
            Back to library lesson
          </Link>
        ) : (
          <button
            type="button"
            className="text-sm font-medium text-primary underline"
            onClick={() => router.push(preview.isLibraryPreview ? '/library?tab=courses' : '/hatch/learn')}
          >
            {locked ? 'Back to course overview' : 'Try again'}
          </button>
        )}
      </div>
    );
  }

  if (engineBlueprint && course && currentModule) {
    const blocks = currentModule.blocks ?? [];
    const selected =
      blocks.find((block) => block.id === initialBlockId) ?? blocks[0];
    const lessonKeyFromBlock = (block: (typeof blocks)[number] | undefined) =>
      block && typeof block === 'object' && 'payload' in block && block.payload && typeof block.payload === 'object' && 'id' in block.payload
        ? String((block.payload as { id?: string }).id || '')
        : null;
    const lessonHrefs: Record<string, string> = {};
    for (const courseModule of course.modules ?? []) {
      for (const block of courseModule.blocks ?? []) {
        const key = lessonKeyFromBlock(block);
        if (key) {
          lessonHrefs[key] = preview.isLibraryPreview
            ? buildLibraryLearnerPreviewHref({
                courseId: course.id,
                moduleId: courseModule.id,
                blockId: block.id,
                returnTo: preview.returnTo || undefined,
              })
            : hatchLearnModuleHref(courseModule.id, {
                courseId: course.id,
                enrollmentId: searchParams.get('enrollment_id'),
                blockId: block.id,
              });
        }
      }
    }
    return (
      <CoursePlayer
        courseId={course.id}
        moduleId={currentModule.id}
        lessonId={selected?.id || moduleId}
        lessonKey={lessonKeyFromBlock(selected)}
        lessonHrefs={lessonHrefs}
        blueprint={engineBlueprint}
      />
    );
  }

  if (!currentModule || !course) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-center">
        <p className="text-muted-foreground">Module not found.</p>
        {previewBackHref ? (
          <Link href={previewBackHref} className="mt-3 inline-block text-sm font-medium text-primary underline">
            Back to library
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {preview.isLibraryPreview ? (
        <div className="sticky top-0 z-20 border-b border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-2.5">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <p className="text-sn-sm font-medium text-[color:var(--blue)]">
              Reviewing as learner — progress is not saved
            </p>
            {previewBackHref ? (
              <Link
                href={previewBackHref}
                className="text-sn-sm font-semibold text-[color:var(--blue)] underline-offset-2 hover:underline"
              >
                Back to course
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
      {completeError ? (
        <div className="mx-auto w-full max-w-2xl px-4 pt-3">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-center text-sm text-foreground">
            {completeError}{' '}
            <button
              type="button"
              className="font-medium text-primary underline"
              onClick={() => setCompleteError(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
      <ModuleRoom
        courseId={course.id}
        module={currentModule}
        onBack={handleBack}
        onCompleteModule={handleCompleteModule}
        onRefreshModule={
          preview.isLibraryPreview ? loadLibraryPreview : () => fetchModule(moduleId)
        }
        initialBlockId={initialBlockId}
        backLabel={preview.isLibraryPreview ? 'Back to course' : undefined}
        hasNextModule={hasNextModule}
        contentReviewMode={!preview.isLibraryPreview && role !== 'salesrep'}
        forceLearnerUi={preview.isLibraryPreview}
        ignoreLocalProgress={preview.isLibraryPreview}
      />
    </div>
  );
}

export default function ModuleLearningPage() {
  return (
    <Suspense fallback={<HatchLearnModuleRoomSkeleton />}>
      <ModuleLearningInner />
    </Suspense>
  );
}
