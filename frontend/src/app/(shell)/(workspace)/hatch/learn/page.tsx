'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, LayoutDashboard } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getProgress, type ProgressOverview } from '@/features/hatch-learning/api';
import { useAuthStore } from '@/store/authStore';
import { getStoredRepHomeEnrollmentId } from '@/features/home/repHomeQueries';
import { isModuleUnlocked } from '@/features/hatch-learning/sequentialAccess';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { HatchLearnHomeSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { HATCH_LEARN_DASHBOARD_INNER } from '@/lib/hatchLearnDashboardChrome';
import { HatchLearnCourseLanding } from '@/features/hatch-learning/components';
import { hatchLearnModuleHref } from '@/lib/hatch/hatchLearnModuleHref';

const DASH_BLUE_TEXT = 'var(--sn-dash-text-brand)';
const DASH_BLUE_SUBTLE = 'var(--sn-dash-brand-subtle)';
const DASH_BLUE_BORDER = 'var(--sn-dash-brand-border)';

const DASH_BUTTON_CLASS = cn(
  'border-0 !bg-[color:var(--sn-dash-brand)] !text-white',
  'shadow-[0_2px_10px_rgba(79,142,247,0.35)]',
  'hover:!bg-[color:var(--sn-dash-brand-hover)] hover:!text-white hover:shadow-[0_4px_14px_rgba(79,142,247,0.4)] hover:opacity-100',
  'focus-visible:ring-[color:var(--sn-dash-brand)]',
);

function HatchLearnOverviewInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sectionFromUrl = searchParams.get('section')?.trim() || null;
  const { user } = useAuthStore();
  const enrollmentId =
    searchParams.get('enrollment_id') || getStoredRepHomeEnrollmentId(user?.id);
  const courseId = searchParams.get('course_id');

  const [progress, setProgress] = useState<ProgressOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accessMessage, setAccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      const res = await getProgress(
        enrollmentId || courseId
          ? { enrollmentId: enrollmentId ?? undefined, courseId: courseId ?? undefined }
          : undefined,
      );
      if (cancelled) return;
      if (res.status === 404 || (res.error && res.error.includes('No active enrollment'))) {
        setProgress(null);
        setError(null);
      } else if (res.error) {
        setError(res.error);
        setProgress(null);
      } else {
        setProgress(res.data);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [enrollmentId, courseId]);

  const sortedModules = useMemo(
    () => [...(progress?.modules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [progress?.modules],
  );

  const hasCourse = Boolean(progress && progress.total_modules > 0);

  const openModulePlayer = (moduleId: string, opts?: { blockId?: string; focus?: 'voice' }) => {
    const mod = sortedModules.find((m) => m.id === moduleId);
    if (mod && !isModuleUnlocked(mod, sortedModules)) {
      setAccessMessage('Complete the previous section before opening this one.');
      return;
    }
    setAccessMessage(null);
    const href = hatchLearnModuleHref(moduleId, {
      courseId: progress?.course_id ?? courseId,
      enrollmentId: progress?.enrollment_id ?? enrollmentId,
      blockId: opts?.blockId,
    });
    const withFocus =
      opts?.focus
        ? `${href}${href.includes('?') ? '&' : '?'}focus=${encodeURIComponent(opts.focus)}`
        : href;
    router.push(withFocus);
  };

  if (loading) {
    return (
      <HatchLearnDashboardShell innerClassName={cn(HATCH_LEARN_DASHBOARD_INNER, 'py-6')}>
        <HatchLearnHomeSkeleton />
      </HatchLearnDashboardShell>
    );
  }

  if (error) {
    return (
      <HatchLearnDashboardShell innerClassName={cn(HATCH_LEARN_DASHBOARD_INNER, 'py-6')}>
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      </HatchLearnDashboardShell>
    );
  }

  if (!hasCourse) {
    return (
      <HatchLearnDashboardShell innerClassName={cn(HATCH_LEARN_DASHBOARD_INNER, 'flex items-center justify-center py-20')}>
        <div className="max-w-sm text-center">
          <div
            className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border"
            style={{ borderColor: DASH_BLUE_BORDER, background: DASH_BLUE_SUBTLE }}
          >
            <BookOpen className="h-7 w-7" style={{ color: DASH_BLUE_TEXT }} />
          </div>
          <p className="text-lg font-semibold text-foreground">No modules assigned yet</p>
          <p className="mx-auto mt-2 text-sm leading-relaxed text-muted-foreground">
            Training is assigned by your admin. Once enrolled, your course will appear here.
          </p>
          <Button asChild className={cn('mt-6 rounded-xl', DASH_BUTTON_CLASS)}>
            <Link href="/home#rep-course-map">
              <LayoutDashboard className="mr-2 h-4 w-4" />
              Back to course map
            </Link>
          </Button>
        </div>
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell innerClassName={cn(HATCH_LEARN_DASHBOARD_INNER, '!pb-12')}>
      {accessMessage ? (
        <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-[13px] text-[color:var(--t1)]">
          {accessMessage}
        </div>
      ) : null}
      {progress ? (
        <HatchLearnCourseLanding
          progress={progress}
          modules={sortedModules}
          initialExpandedModuleId={sectionFromUrl}
          onOpenModule={openModulePlayer}
          backHref="/home#rep-course-map"
        />
      ) : null}
    </HatchLearnDashboardShell>
  );
}

export default function HatchLearnOverviewPage() {
  return (
    <Suspense
      fallback={
        <HatchLearnDashboardShell innerClassName={cn(HATCH_LEARN_DASHBOARD_INNER, 'py-6')}>
          <HatchLearnHomeSkeleton />
        </HatchLearnDashboardShell>
      }
    >
      <HatchLearnOverviewInner />
    </Suspense>
  );
}
