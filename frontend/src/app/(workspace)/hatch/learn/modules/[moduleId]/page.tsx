'use client';

import { useEffect, useCallback, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useHatchCourseRoomsStore } from '@/store/hatchCourseRoomsStore';
import { ModuleRoom } from '@/features/hatch-course-rooms';
import { HatchLearnModuleRoomSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

export default function ModuleLearningPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const moduleId = params.moduleId as string;
  const initialBlockId = searchParams.get('blockId');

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

  // Ensure the course is loaded first (if user navigates directly to module URL)
  useEffect(() => {
    fetchCourse();
  }, [fetchCourse]);

  useEffect(() => {
    const isCurrentModuleReady =
      currentModule?.id === moduleId &&
      Array.isArray(currentModule.blocks);
    if (moduleId && !isCurrentModuleReady) {
      fetchModule(moduleId);
    }
  }, [moduleId, fetchModule, currentModule]);

  const handleBack = useCallback(() => {
    router.push('/hatch/learn');
  }, [router]);

  const handleCompleteModule = useCallback(async () => {
    setCompleteError(null);
    const out = await completeModule(moduleId);
    if (!out.ok) {
      setCompleteError(out.error);
      return;
    }
    setJustCompletedModuleId(moduleId);
    const resolvedNextModuleId = out.nextModuleId ?? nextModuleId;
    if (resolvedNextModuleId && resolvedNextModuleId !== moduleId) {
      router.push(`/hatch/learn/modules/${resolvedNextModuleId}`);
    } else if (out.courseCompleted) {
      router.push('/hatch/learn/complete');
    } else {
      router.push('/hatch/learn');
    }
  }, [moduleId, nextModuleId, completeModule, setJustCompletedModuleId, router]);

  if (moduleLoading) {
    return <HatchLearnModuleRoomSkeleton />;
  }

  if (error) {
    return (
      <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-6 text-center">
        <p className="text-destructive">{error}</p>
      </div>
    );
  }

  if (!currentModule) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-center">
        <p className="text-muted-foreground">Module not found.</p>
      </div>
    );
  }

  const courseIdForRoom = course?.id ?? '';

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
        courseId={courseIdForRoom}
        module={currentModule}
        onBack={handleBack}
        onCompleteModule={handleCompleteModule}
        onRefreshModule={() => fetchModule(moduleId)}
        initialBlockId={initialBlockId}
      />
    </div>
  );
}
