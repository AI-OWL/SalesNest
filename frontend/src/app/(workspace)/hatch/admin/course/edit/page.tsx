'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { AiEditPanel } from '@/features/hatch-course/components/AiEditPanel';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { hatchSectionSurface } from '@/components/hatch/hatchUiTokens';
import { HatchFullPageSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

function CourseEditWithAiInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const courseIdParam = searchParams.get('courseId')?.trim() || null;
  const { course, loading, fetchCourseWithFallback, fetchCourse } = useHatchCourseStore();

  useEffect(() => {
    if (courseIdParam) {
      void fetchCourse(courseIdParam);
      return;
    }
    void fetchCourseWithFallback();
  }, [courseIdParam, fetchCourse, fetchCourseWithFallback]);

  if (loading) {
    return (
      <div className="py-10">
        <HatchFullPageSkeleton page="AI-assisted editor" detail="loading program content for editing" />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground mb-4">No course found to edit.</p>
        <Button onClick={() => router.push('/library')}>
          Back to The Lab
        </Button>
      </div>
    );
  }

  const handleChangesApplied = () => {
    fetchCourse(course.id);
  };

  return (
    <div className="space-y-6">
      <HatchPageHeader
        badge="AI assist"
        title="Edit with AI"
        description="Review structure and apply AI-suggested updates to your Hatch course."
        backHref="/library"
        backLabel="Back to library"
      />
      <p className="-mt-2 mb-4 text-sm text-muted-foreground">
        <Link href="/hatch/admin/team" className="font-medium text-primary underline-offset-4 hover:underline">
          Assign teammates
        </Link>{' '}
        from Team admin when you are ready.
      </p>

      {/* Split Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Current Course Structure */}
        <div className={hatchSectionSurface('p-6')}>
          <h2 className="text-lg font-semibold mb-4">Current Course Structure</h2>
          <div className="space-y-3">
            <div>
              <span className="text-sm text-muted-foreground">Title</span>
              <p className="font-medium">{course.title}</p>
            </div>
            {course.description && (
              <div>
                <span className="text-sm text-muted-foreground">Description</span>
                <p className="text-sm">{course.description}</p>
              </div>
            )}
            <div>
              <span className="text-sm text-muted-foreground">
                Modules ({course.modules.length})
              </span>
              <div className="mt-2 space-y-2">
                {course.modules
                  .sort((a, b) => a.order_index - b.order_index)
                  .map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center gap-2 text-sm p-2 rounded bg-surface"
                    >
                      <span className="text-muted-foreground font-mono w-6">
                        {m.order_index}.
                      </span>
                      <span className="flex-1 truncate">{m.title}</span>
                      <span
                        className={`text-xs px-1.5 py-0.5 rounded ${
                          m.status === 'ready'
                            ? 'bg-success/20 text-success'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {m.status}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {m.content_blocks.length} blocks
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: AI Edit Panel */}
        <AiEditPanel
          courseId={course.id}
          course={course}
          onChangesApplied={handleChangesApplied}
        />
      </div>
    </div>
  );
}

export default function CourseEditWithAiPage() {
  return (
    <Suspense
      fallback={
        <div className="py-10">
          <HatchFullPageSkeleton page="AI-assisted editor" detail="loading program content for editing" />
        </div>
      }
    >
      <CourseEditWithAiInner />
    </Suspense>
  );
}
