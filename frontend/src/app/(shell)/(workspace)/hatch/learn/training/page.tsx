'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { HatchLearnTrainingSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { useHatchCourseRoomsStore } from '@/store/hatchCourseRoomsStore';
import { CourseRoomsOverview } from '@/features/hatch-course-rooms';
import { hatchLearnModuleHref } from '@/lib/hatch/hatchLearnModuleHref';

/** Assigned course modules — only what your org admin published and enrolled you in. */
function HatchLearnTrainingInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const courseId = searchParams.get('course_id');
  const enrollmentId = searchParams.get('enrollment_id');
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
    void fetchCourse({ courseId, enrollmentId });
  }, [fetchCourse, courseId, enrollmentId]);

  const handleEnterModule = (moduleId: string) => {
    router.push(
      hatchLearnModuleHref(moduleId, {
        courseId: course?.id ?? courseId,
        enrollmentId: enrollmentId ?? null,
      }),
    );
  };

  if (loading || !initialized) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <HatchLearnTrainingSkeleton />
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

export default function HatchLearnTrainingPage() {
  return (
    <Suspense
      fallback={
        <HatchLearnDashboardShell innerClassName="py-6">
          <HatchLearnTrainingSkeleton />
        </HatchLearnDashboardShell>
      }
    >
      <HatchLearnTrainingInner />
    </Suspense>
  );
}
