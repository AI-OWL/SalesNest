'use client';

import { useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useHatchCourseRoomsStore } from '@/store/hatchCourseRoomsStore';
import { ModuleRoom } from '@/features/hatch-course-rooms';

export default function ModuleLearningPage() {
  const params = useParams();
  const router = useRouter();
  const moduleId = params.moduleId as string;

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
    if (moduleId) {
      fetchModule(moduleId);
    }
  }, [moduleId, fetchModule]);

  const handleBack = useCallback(() => {
    router.push('/hatch/learn');
  }, [router]);

  const handleCompleteModule = useCallback(async () => {
    await completeModule(moduleId);
    setJustCompletedModuleId(moduleId);
    if (nextModuleId) {
      router.push(`/hatch/learn/modules/${nextModuleId}`);
    } else {
      router.push('/hatch/learn');
    }
  }, [moduleId, nextModuleId, completeModule, setJustCompletedModuleId, router]);

  const handleViewSkillTree = useCallback(() => {
    setJustCompletedModuleId(moduleId);
    router.push('/hatch/learn');
  }, [moduleId, setJustCompletedModuleId, router]);

  if (moduleLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-6 text-center">
        <p className="text-destructive">{error}</p>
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
    <ModuleRoom
      courseId={course.id}
      module={currentModule}
      onBack={handleBack}
      onCompleteModule={handleCompleteModule}
      onViewSkillTree={handleViewSkillTree}
    />
  );
}
