'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useHatchCourseRoomsStore } from '@/store/hatchCourseRoomsStore';
import { CourseRoomsOverview } from '@/features/hatch-course-rooms';

export default function HatchLearnPage() {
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
      <div className="rounded-lg border border-border bg-card p-6 text-center">
        <p className="text-muted-foreground">
          No active enrollment found. Contact your manager to get enrolled.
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
