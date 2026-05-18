'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { AiEditPanel } from '@/features/hatch-course/components/AiEditPanel';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { cn } from '@/lib/utils';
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
        badgeClassName="border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]"
        title="Edit with AI"
        description="Review structure and apply AI-suggested updates to your Hatch course."
        backHref="/library"
        backLabel="Back to library"
      />
      <p className="-mt-2 mb-4 text-sm text-muted-foreground">
        <Link
          href="/hatch/admin/team"
          className="font-medium text-[color:var(--blue)] underline-offset-4 hover:underline hover:text-[color:var(--blue-h)]"
        >
          Assign teammates
        </Link>{' '}
        from Team admin when you are ready.
      </p>

      {/* Split Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Current Course Structure */}
        <div
          className={cn(
            'rounded-2xl border border-[color:var(--line)] bg-[color:var(--s3)] p-6 shadow-sm',
            'text-[color:var(--t1)]'
          )}
        >
          <h2 className="mb-4 text-lg font-semibold text-[color:var(--t1)]">Current Course Structure</h2>
          <div className="space-y-3">
            <div>
              <span className="text-sm text-[color:var(--t2)]">Title</span>
              <p className="font-medium text-[color:var(--t1)]">{course.title}</p>
            </div>
            {course.description && (
              <div>
                <span className="text-sm text-[color:var(--t2)]">Description</span>
                <p className="text-sm text-[color:var(--t1)]">{course.description}</p>
              </div>
            )}
            <div>
              <span className="text-sm text-[color:var(--t2)]">Modules ({course.modules.length})</span>
              <div className="mt-2 space-y-2">
                {course.modules
                  .sort((a, b) => a.order_index - b.order_index)
                  .map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center gap-2 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/40 px-3 py-2.5 text-sm text-[color:var(--t1)]"
                    >
                      <span className="w-6 font-mono text-[color:var(--t3)]">{m.order_index}.</span>
                      <span className="flex-1 truncate">{m.title}</span>
                      <span
                        className={
                          m.status === 'ready'
                            ? 'rounded-lg bg-[color:var(--bt)] px-2 py-0.5 text-xs font-medium text-[color:var(--blue)] ring-1 ring-[color:var(--bb)]'
                            : 'rounded-lg bg-[color:var(--s2)] px-2 py-0.5 text-xs text-[color:var(--t2)] ring-1 ring-[color:var(--line)]'
                        }
                      >
                        {m.status}
                      </span>
                      <span className="text-xs text-[color:var(--t2)]">{m.content_blocks.length} blocks</span>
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
