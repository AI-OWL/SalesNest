'use client';

import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { CourseHub } from '@/features/hatch-course/components/CourseHub';
import { CourseSelector } from '@/features/hatch-course/components/CourseSelector';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';

export default function CourseOverviewPage() {
  const {
    course,
    courses,
    loading,
    error,
    initialized,
    fetchCourse,
    fetchAllCourses,
    fetchCourseWithFallback,
    clearError,
  } = useHatchCourseStore();

  useEffect(() => {
    if (!initialized && !loading) {
      fetchCourseWithFallback();
    }
  }, [initialized, loading, fetchCourseWithFallback]);

  useEffect(() => {
    fetchAllCourses();
  }, [fetchAllCourses]);

  if (loading && !initialized) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[min(100%,92rem)] space-y-8 pb-10">
      {error && (
        <div
          className="flex items-center justify-between rounded-xl border p-4"
          style={{
            background: 'var(--sn-danger-soft)',
            borderColor: 'var(--sn-danger-border)',
          }}
        >
          <p className="text-sm text-destructive">{error}</p>
          <Button variant="ghost" size="sm" onClick={clearError}>
            Dismiss
          </Button>
        </div>
      )}

      <HatchPageHeader
        badge="Course hub"
        title="Course hub"
        description="See what is live, edit your draft, publish when you are ready."
        className="mb-2"
        actions={
          <>
            {course ? (
              <>
                <span
                  className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    course.status === 'published'
                      ? 'bg-success/20 text-success'
                      : course.status === 'draft'
                        ? 'bg-muted text-muted-foreground'
                        : 'bg-warning/20 text-warning'
                  }`}
                >
                  {course.status}
                </span>
                <span className="shrink-0 text-sm text-muted-foreground">v{String(course.version)}</span>
              </>
            ) : null}
            {courses.length > 1 && (
              <CourseSelector
                courses={courses}
                selectedId={course?.id || null}
                onSelect={(id) => fetchCourse(id)}
              />
            )}
          </>
        }
      />

      <CourseHub />
    </div>
  );
}
