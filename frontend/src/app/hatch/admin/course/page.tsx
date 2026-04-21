'use client';

import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { CourseHub } from '@/features/hatch-course/components/CourseHub';
import { CourseSelector } from '@/features/hatch-course/components/CourseSelector';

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
      <HatchLeadLibraryPageChrome>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </HatchLeadLibraryPageChrome>
    );
  }

  return (
    <HatchLeadLibraryPageChrome>
      {error && (
        <div
          className="flex items-center justify-between rounded-2xl border border-border bg-card p-4 shadow-sm"
          style={{
            background: 'var(--sn-danger-soft)',
            borderColor: 'var(--sn-danger-border)',
          }}
        >
          <p className="text-sm text-destructive">{error}</p>
          <Button variant="ghost" size="sm" className="rounded-xl" onClick={clearError}>
            Dismiss
          </Button>
        </div>
      )}

      <HatchPageHeader
        title="Course"
        backHref="/hatch/dashboard"
        backLabel="Back to dashboard"
        actions={
          courses.length > 1 ? (
            <CourseSelector
              courses={courses}
              selectedId={course?.id || null}
              onSelect={(id) => fetchCourse(id)}
            />
          ) : undefined
        }
      />

      <CourseHub />
    </HatchLeadLibraryPageChrome>
  );
}
