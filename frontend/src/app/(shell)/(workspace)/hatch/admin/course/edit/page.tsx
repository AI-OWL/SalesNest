'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, UserPlus } from 'lucide-react';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal';
import { AiEditPanel } from '@/features/hatch-course/components/AiEditPanel';
import { CourseStructurePanel } from '@/features/hatch-course/components/CourseStructurePanel';
import { HatchStructureDetailModal } from '@/features/hatch-course/components/HatchStructureDetailModal';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { useToast, Toast } from '@/app/(shell)/settings/settings-sections';
import { cn } from '@/lib/utils';

function CourseEditWithAiInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const courseIdParam = searchParams.get('courseId')?.trim() || null;
  const { course, loading, fetchCourseWithFallback, fetchCourse } = useHatchCourseStore();
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const { toast, show: showToast } = useToast();

  useEffect(() => {
    if (courseIdParam) {
      void fetchCourse(courseIdParam);
      return;
    }
    void fetchCourseWithFallback();
  }, [courseIdParam, fetchCourse, fetchCourseWithFallback]);

  const handleChangesApplied = () => {
    if (course) void fetchCourse(course.id);
  };

  const openModuleDetail = (moduleId: string) => {
    setSelectedModuleId(moduleId);
    setDetailOpen(true);
  };

  if (loading) {
    return (
      <div className="flex min-h-[min(420px,70dvh)] flex-1 items-center justify-center py-16">
        <RouteMorphLoading label="Loading course editor" variant="embedded" />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <p className="mb-4 text-[14px] text-[color:var(--t2)]">No course found to edit.</p>
        <button
          type="button"
          onClick={() => router.push('/library')}
          className="inline-flex h-9 items-center rounded-lg bg-[color:var(--s2)] px-4 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
        >
          Back to Library
        </button>
      </div>
    );
  }

  const hatchAssistHidden = detailOpen;

  return (
    <div className="space-y-7 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <header>
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t2)]"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back
        </button>

        <div className="mt-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
              {hatchAssistHidden ? 'Module editor' : 'Hatch Assist'}
            </p>
            <h1 className="mb-2 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
              Edit with Hatch
            </h1>
            <p className="text-[13px] leading-snug text-[color:var(--t2)]">
              {hatchAssistHidden
                ? 'Review lessons and regenerate content. Close the panel to use Hatch Assist again.'
                : 'Review your course structure, reorder modules, or open a module for lesson details.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEnrollOpen(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 text-[13px] font-semibold text-white transition-opacity duration-150 hover:opacity-90"
          >
            <UserPlus className="size-4" aria-hidden="true" />
            Assign
          </button>
        </div>
      </header>

      <div
        className={cn(
          'grid h-[min(680px,calc(100dvh-13.5rem))] min-h-[480px] grid-cols-1 gap-5',
          !hatchAssistHidden && 'lg:grid-cols-2',
        )}
      >
        <CourseStructurePanel
          className="h-full min-h-0"
          course={course}
          onModuleSelect={openModuleDetail}
          onStructureChange={handleChangesApplied}
        />

        {!hatchAssistHidden ? (
          <AiEditPanel
            className="h-full min-h-0"
            courseId={course.id}
            course={course}
            onChangesApplied={handleChangesApplied}
          />
        ) : null}
      </div>

      <HatchStructureDetailModal
        open={detailOpen}
        onOpenChange={(open) => {
          setDetailOpen(open);
          if (!open) setSelectedModuleId(null);
        }}
        courseId={course.id}
        moduleId={selectedModuleId}
        onUpdated={handleChangesApplied}
      />

      {enrollOpen ? (
        <HatchCourseEnrollModal
          courseId={course.id}
          courseTitle={course.title}
          onClose={() => setEnrollOpen(false)}
          onEnrolled={() => {
            showToast('Course assigned successfully.', 'success');
            window.dispatchEvent(new CustomEvent('hatch-enrollments-changed'));
          }}
        />
      ) : null}
      <Toast toast={toast} />
    </div>
  );
}

export default function CourseEditWithAiPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[min(420px,70dvh)] flex-1 items-center justify-center py-16">
          <RouteMorphLoading label="Loading course editor" variant="embedded" />
        </div>
      }
    >
      <CourseEditWithAiInner />
    </Suspense>
  );
}
