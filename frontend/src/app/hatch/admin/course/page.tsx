'use client';

import { Suspense, useEffect } from 'react';
import { GraduationCap, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/PageHeader';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { CourseHub } from '@/features/hatch-course/components/CourseHub';
import { CourseSelector } from '@/features/hatch-course/components/CourseSelector';
import { CourseAudienceContextBanner } from '@/features/hatch-admin/components/CourseAudienceContextBanner';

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
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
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

      <PageHeader
        title="Course hub"
        subtitle="See what is live, edit your draft, publish when you are ready."
        backHref="/home"
        backLabel="Back to dashboard"
        icon={<GraduationCap className="h-5 w-5" style={{ color: 'var(--sn-red)' }} />}
        actions={
          <>
            {course ? (
              <>
                <span
                  className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    course.status === 'published'
                      ? 'border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] text-[var(--sn-red)]'
                      : course.status === 'draft'
                        ? 'border-transparent bg-muted text-muted-foreground'
                        : 'border-transparent bg-warning/20 text-warning'
                  }`}
                >
                  {course.status}
                </span>
                <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                  v{String(course.version)}
                </span>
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

      <Suspense fallback={null}>
        <CourseAudienceContextBanner />
      </Suspense>

      <CourseHub />
    </div>
  );
}
