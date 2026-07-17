'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useHatchCourseRoomsStore } from '@/store/hatchCourseRoomsStore';
import { useAuthStore } from '@/store/authStore';
import { ModuleRoom } from '@/features/hatch-course-rooms';
import { HatchLearnModuleRoomSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { getEnrollment } from '@/features/hatch-learning/api';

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
  const courseHubHref = role === 'salesrep' ? '/home#rep-course-map' : '/hatch/learn/training';

  const initialBlockId = useMemo(() => {
    const fromBlockId = searchParams.get('blockId')?.trim();
    if (fromBlockId) return fromBlockId;
    return searchParams.get('block')?.trim() || null;
  }, [searchParams]);

  const {
    course,
    currentModule,
    moduleLoading,
    error,
    fetchCourse,
    fetchModule,
    completeModule,
    setJustCompletedModuleId,
  } = useHatchCourseRoomsStore();

  const [completeError, setCompleteError] = useState<string | null>(null);

  const nextModuleId = course?.modules
    ? (() => {
        const i = course.modules.findIndex((m) => m.id === moduleId);
        const next = course.modules[i + 1];
        return next?.id ?? null;
      })()
    : null;

  useEffect(() => {
    void fetchCourse({
      courseId: searchParams.get('course_id'),
      enrollmentId: searchParams.get('enrollment_id'),
    });
  }, [fetchCourse, searchParams]);

  useEffect(() => {
    const isCurrentModuleReady =
      currentModule?.id === moduleId && Array.isArray(currentModule.blocks);
    if (moduleId && !isCurrentModuleReady) {
      fetchModule(moduleId);
    }
  }, [moduleId, fetchModule, currentModule]);

  const handleBack = useCallback(() => {
    router.push(courseHubHref);
  }, [router, courseHubHref]);

  const handleCompleteModule = useCallback(async () => {
    setCompleteError(null);
    const courseQ = course?.id
      ? `?course_id=${encodeURIComponent(course.id)}`
      : '';

    const out = await completeModule(moduleId);
    if (!out.ok) {
      setCompleteError(out.error);
      return;
    }

    setJustCompletedModuleId(moduleId);

    if (out.courseCompleted) {
      router.push(`/hatch/learn/complete${courseQ}`);
      return;
    }

    let resolvedNextModuleId = out.nextModuleId ?? nextModuleId;

    if (!resolvedNextModuleId) {
      const enr = await getEnrollment({
        courseId: course?.id || searchParams.get('course_id'),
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
        `/hatch/learn/modules/${encodeURIComponent(resolvedNextModuleId)}${courseQ}`,
      );
      return;
    }

    router.push(courseHubHref);
  }, [
    moduleId,
    nextModuleId,
    completeModule,
    setJustCompletedModuleId,
    router,
    courseHubHref,
    course?.id,
    searchParams,
  ]);

  if (moduleLoading) {
    return <HatchLearnModuleRoomSkeleton />;
  }

  if (error) {
    const locked = error.toLowerCase().includes('previous section');
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-lg border border-destructive/20 bg-destructive/5 p-6 text-center">
        <p className="text-destructive">{error}</p>
        <button
          type="button"
          className="text-sm font-medium text-primary underline"
          onClick={() => router.push('/hatch/learn')}
        >
          {locked ? 'Back to course overview' : 'Try again'}
        </button>
      </div>
    );
  }

  if (!currentModule || !course) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-center">
        <p className="text-muted-foreground">Module not found.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {completeError && (
        <div className="mx-auto max-w-2xl rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-center text-sm text-foreground">
          {completeError}{' '}
          <button
            type="button"
            className="font-medium text-primary underline"
            onClick={() => setCompleteError(null)}
          >
            Dismiss
          </button>
        </div>
      )}
      <ModuleRoom
        courseId={course.id}
        module={currentModule}
        onBack={handleBack}
        onCompleteModule={handleCompleteModule}
        onRefreshModule={() => fetchModule(moduleId)}
        initialBlockId={initialBlockId}
        hasNextModule={
          Boolean(nextModuleId) ||
          (course?.modules?.length ?? 0) <= 1
        }
      />
    </div>
  );
}

export function ModuleLearningClient() {
  return (
    <Suspense fallback={<HatchLearnModuleRoomSkeleton />}>
      <ModuleLearningInner />
    </Suspense>
  );
}
