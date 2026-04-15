'use client';

import { Suspense, useEffect } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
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
        badge="Curriculum"
        badgeIcon={<Sparkles className="h-3 w-3" />}
        badgeClassName="border-primary/35 bg-gradient-to-r from-primary/14 via-fuchsia-500/12 to-primary/14 text-primary shadow-sm dark:border-primary/25 dark:from-primary/18 dark:via-fuchsia-500/16 dark:to-primary/18"
        title="Course hub"
        description="See what is live, edit your draft, and publish when you are ready."
        backHref="/hatch/dashboard"
        backLabel="Back to Hatch dashboard"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {course ? (
              <>
                <span
                  className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    course.status === 'published'
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-900 shadow-sm dark:border-emerald-400/25 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : course.status === 'draft'
                        ? 'border-amber-500/30 bg-amber-500/[0.08] text-amber-950 dark:border-amber-400/20 dark:bg-amber-950/35 dark:text-amber-200'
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
          </div>
        }
      />

      <Suspense fallback={null}>
        <CourseAudienceContextBanner />
      </Suspense>

      <CourseHub />
    </HatchLeadLibraryPageChrome>
  );
}
