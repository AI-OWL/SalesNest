'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useHatchCourseRoomsStore } from '@/store/hatchCourseRoomsStore';
import { CourseRoomsOverview } from '@/features/hatch-course-rooms';

/** Assigned course modules — only what your org admin published and enrolled you in. */
export default function HatchLearnTrainingPage() {
  const router = useRouter();
  const {
    course,
    loading,
    error,
    initialized,
    justCompletedModuleId,
    fetchCourse,
    setJustCompletedModuleId,
  } = useHatchCourseRoomsStore();

  useEffect(() => {
    fetchCourse();
  }, [fetchCourse]);

  const handleEnterModule = (moduleId: string) => {
    router.push(`/hatch/learn/modules/${moduleId}`);
  };

  if (loading || !initialized) {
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

  if (!course) {
    return (
      <div className="rounded-2xl border border-border/80 bg-card/80 p-8 text-center shadow-sm ring-1 ring-black/[0.04] dark:bg-card/60 dark:ring-white/[0.06]">
        <p className="text-base font-medium text-foreground">No course assigned yet</p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Your admin generates Hatch curricula and enrolls your team. When a course is assigned to you, your
          modules will appear here.
        </p>
      </div>
    );
  }

  return (
    <CourseRoomsOverview
      course={course}
      onEnterModule={handleEnterModule}
      justCompletedModuleId={justCompletedModuleId}
      onClearJustCompleted={() => setJustCompletedModuleId(null)}
    />
  );
}
