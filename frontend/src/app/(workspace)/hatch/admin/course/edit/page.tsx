'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Users } from 'lucide-react';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { AiEditPanel } from '@/features/hatch-course/components/AiEditPanel';
import { HatchFullPageSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { cn } from '@/lib/utils';

function moduleStatusStyle(status: string): string {
  const s = status.toLowerCase();
  if (s === 'ready' || s === 'published') return 'bg-[color:var(--gt)] text-[color:var(--g)]';
  if (s === 'draft') return 'bg-[color:var(--at)] text-[color:var(--a)]';
  return 'bg-[color:var(--s4)] text-[color:var(--t2)]';
}

function moduleStatusDot(status: string): string {
  const s = status.toLowerCase();
  if (s === 'ready' || s === 'published') return 'bg-[color:var(--g)]';
  if (s === 'draft') return 'bg-[color:var(--a)]';
  return 'bg-[color:var(--t3)]';
}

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
        <HatchFullPageSkeleton page="Hatch-assisted editor" detail="loading program content for editing" />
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
          className="inline-flex h-9 items-center rounded-lg border border-[color:var(--line2)] px-4 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
        >
          Back to Library
        </button>
      </div>
    );
  }

  const handleChangesApplied = () => { fetchCourse(course.id); };
  const sortedModules = [...course.modules].sort((a, b) => a.order_index - b.order_index);

  return (
    <div className="space-y-7 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">

      {/* ── Header — workspace cadence ── */}
      <header>
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t3)] transition-colors duration-150 hover:text-[color:var(--t2)]"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back
        </button>

        <div className="mt-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
              Hatch Assist
            </p>
            <h1 className="mb-2 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
              Edit with Hatch
            </h1>
            <p className="text-[13px] leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
              Review your course structure and apply Hatch-suggested updates.
            </p>
          </div>
          <Link
            href="/hatch/admin/team"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] px-3.5 text-[13px] font-medium text-[color:var(--t1)] transition-colors duration-150 hover:bg-[color:var(--s3)]"
          >
            <Users className="size-3.5" aria-hidden="true" />
            Assign team
          </Link>
        </div>
      </header>

      {/* ── Two-column layout ── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">

        {/* ── Left: Course Structure ── */}
        <div className="flex flex-col gap-4 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-6 shadow-[0_2px_12px_rgba(0,0,0,0.22)]">

          {/* Panel header */}
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Current structure</p>
            <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {course.title}
            </h2>
            {course.description && (
              <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)]">
                {course.description}
              </p>
            )}
          </div>

          {/* Module count */}
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
            {sortedModules.length} {sortedModules.length === 1 ? 'Module' : 'Modules'}
          </p>

          {/* Module list */}
          <div className="space-y-2">
            {sortedModules.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-3 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3.5 py-3"
              >
                {/* Index badge */}
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[color:var(--bt)] text-[12px] font-bold text-[color:var(--blue)]">
                  {m.order_index}
                </span>

                {/* Title */}
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium tracking-[-0.01em] text-[color:var(--t1)]">
                  {m.title}
                </span>

                {/* Block count */}
                <span className="shrink-0 text-[11px] tabular-nums text-[color:var(--t3)]">
                  {m.content_blocks.length}b
                </span>

                {/* Status */}
                <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide', moduleStatusStyle(m.status))}>
                  <span className={cn('size-1.5 rounded-full', moduleStatusDot(m.status))} aria-hidden="true" />
                  {m.status}
                </span>
              </div>
            ))}

            {sortedModules.length === 0 && (
              <p className="py-6 text-center text-[13px] text-[color:var(--t2)]">No modules yet.</p>
            )}
          </div>
        </div>

        {/* ── Right: AI Edit Panel ── */}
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
          <HatchFullPageSkeleton page="Hatch-assisted editor" detail="loading program content for editing" />
        </div>
      }
    >
      <CourseEditWithAiInner />
    </Suspense>
  );
}
