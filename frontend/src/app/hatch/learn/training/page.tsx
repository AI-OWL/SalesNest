'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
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
      <HatchLearnDashboardShell innerClassName="flex min-h-[50vh] items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden />
      </HatchLearnDashboardShell>
    );
  }

  if (error) {
    return (
      <HatchLearnDashboardShell innerClassName="py-8">
        <div className="rounded-xl border border-destructive/25 bg-destructive/5 px-5 py-4 text-center text-sm text-destructive">
          {error}
        </div>
      </HatchLearnDashboardShell>
    );
  }

  if (!course) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-xl dark:border-white/10">
          <p className="text-base font-medium text-foreground">No course assigned yet</p>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
            Your admin generates Hatch curricula and enrolls your team. When a course is assigned to you, your modules
            will appear here.
          </p>
        </div>
      </HatchLearnDashboardShell>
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
