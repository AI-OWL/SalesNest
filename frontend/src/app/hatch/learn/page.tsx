'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, LayoutDashboard } from 'lucide-react';
import { getProgress, type ProgressOverview } from '@/features/hatch-learning/api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { HatchLearnHomeSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { SnakeCityPath } from '@/features/hatch-course-rooms/components/SnakeCityPath';

const DASH_BLUE        = 'var(--sn-dash-brand)';
const DASH_BLUE_TEXT   = 'var(--sn-dash-text-brand)';
const DASH_BLUE_SUBTLE = 'var(--sn-dash-brand-subtle)';
const DASH_BLUE_BORDER = 'var(--sn-dash-brand-border)';

const DASH_BUTTON_CLASS = cn(
  'border-0 !bg-[color:var(--sn-dash-brand)] !text-white',
  'shadow-[0_2px_10px_rgba(79,142,247,0.35)]',
  'hover:!bg-[color:var(--sn-dash-brand-hover)] hover:!text-white hover:shadow-[0_4px_14px_rgba(79,142,247,0.4)] hover:opacity-100',
  'focus-visible:ring-[color:var(--sn-dash-brand)]',
);

export default function HatchLearnOverviewPage() {
  const [progress, setProgress]   = useState<ProgressOverview | null>(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);

  // Fetch only the core module progress data
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true); setError(null);
      const res = await getProgress();
      if (cancelled) return;
      if (res.status === 404 || (res.error && res.error.includes('No active enrollment'))) {
        setProgress(null); setError(null);
      } else if (res.error) {
        setError(res.error); setProgress(null);
      } else {
        setProgress(res.data);
      }
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  const sortedModules = useMemo(
    () => [...(progress?.modules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [progress?.modules],
  );
  
  const nextModule = useMemo(() => sortedModules.find((m) => m.progress_status !== 'completed'), [sortedModules]);
  
  const allComplete = useMemo(
    () => Boolean(progress?.total_modules && progress.completed_modules >= progress.total_modules),
    [progress],
  );

  const hasCourse = Boolean(progress && progress.total_modules > 0);

  // Loading State
  if (loading) return (
    <HatchLearnDashboardShell innerClassName="py-6">
      <HatchLearnHomeSkeleton />
    </HatchLearnDashboardShell>
  );

  // Error State
  if (error) return (
    <HatchLearnDashboardShell innerClassName="py-6">
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
        {error}
      </div>
    </HatchLearnDashboardShell>
  );

  // Empty State (No course assigned)
  if (!hasCourse) return (
    <HatchLearnDashboardShell innerClassName="flex items-center justify-center py-20">
      <div className="max-w-sm text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border"
          style={{ borderColor: DASH_BLUE_BORDER, background: DASH_BLUE_SUBTLE }}>
          <BookOpen className="h-7 w-7" style={{ color: DASH_BLUE_TEXT }} />
        </div>
        <p className="text-lg font-semibold text-foreground">No modules assigned yet</p>
        <p className="mx-auto mt-2 text-sm leading-relaxed text-muted-foreground">
          Training is assigned by your admin. Once enrolled, modules appear here.
        </p>
        <Button asChild className={cn('mt-6 rounded-xl', DASH_BUTTON_CLASS)}>
          <Link href="/hatch/learn/training">
            <LayoutDashboard className="mr-2 h-4 w-4" />My training
          </Link>
        </Button>
      </div>
    </HatchLearnDashboardShell>
  );

  // Main Floating Path View
  return (
    <HatchLearnDashboardShell innerClassName="!p-0 !m-0 !max-w-none flex flex-col min-h-[calc(100vh-4rem)]">
      {/* The map container takes full available height and width.
        If SnakeCityPath has its own background/border, remove it inside the SnakeCityPath component. 
      */}
      <div className="relative flex flex-1 w-full items-center justify-center overflow-hidden">
        <SnakeCityPath
          modules={sortedModules}
          nextModuleId={nextModule?.id}
        />
      </div>

      {allComplete && (
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 w-full max-w-lg rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.08] px-8 py-8 text-center backdrop-blur-md shadow-2xl">
          <p className="text-3xl">🎉</p>
          <p className="mt-3 text-lg font-bold text-foreground">Floor complete!</p>
          <p className="mt-2 text-sm text-emerald-400">
            You've walked the entire floor. Your voice certification is now unlocked.
          </p>
          <Button asChild className={cn('mt-5 rounded-xl', DASH_BUTTON_CLASS)}>
            <Link href="/hatch/learn/training">View certification →</Link>
          </Button>
        </div>
      )}
    </HatchLearnDashboardShell>
  );
}