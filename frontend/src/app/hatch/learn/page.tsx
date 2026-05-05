'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle2, ChevronRight, LayoutDashboard, Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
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
  const router = useRouter();
  const [progress, setProgress]   = useState<ProgressOverview | null>(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [view, setView] = useState<'journey' | 'overview'>('journey');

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
  const completedCount = useMemo(
    () => sortedModules.filter((m) => m.progress_status === 'completed').length,
    [sortedModules],
  );
  const overallPct = useMemo(
    () => (sortedModules.length ? Math.round((completedCount / sortedModules.length) * 100) : 0),
    [completedCount, sortedModules.length],
  );
  const totalPoints = useMemo(
    () => sortedModules.reduce((sum, _m, i) => sum + (i + 1) * 25, 0),
    [sortedModules],
  );
  const earnedPoints = useMemo(
    () =>
      sortedModules.reduce(
        (sum, m, i) => sum + (m.progress_status === 'completed' ? (i + 1) * 25 : 0),
        0,
      ),
    [sortedModules],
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
      <div className="border-b border-[color:var(--line2)] bg-[color:var(--s3)]/90 px-5 py-5 backdrop-blur sm:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">Course</p>
            <h1 className="mt-2 text-balance text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)] sm:text-[30px]">
              {progress?.course_title || 'Sales Fundamentals'}
            </h1>
          </div>
          <div className="inline-flex rounded-full border border-border bg-muted/40 p-1">
            <button
              type="button"
              className="rounded-full px-4 py-1.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: view === 'journey' ? DASH_BLUE : 'transparent',
                color: view === 'journey' ? 'white' : undefined,
              }}
              onClick={() => setView('journey')}
            >
              Journey
            </button>
            <button
              type="button"
              className="rounded-full px-4 py-1.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: view === 'overview' ? DASH_BLUE : 'transparent',
                color: view === 'overview' ? 'white' : undefined,
              }}
              onClick={() => setView('overview')}
            >
              Overview
            </button>
          </div>
        </div>
      </div>

      {view === 'journey' ? (
        <div className="relative flex flex-1 w-full items-center justify-center overflow-hidden">
          <SnakeCityPath
            modules={sortedModules}
            nextModuleId={nextModule?.id}
            onEnter={(moduleId) => router.push(`/hatch/learn/modules/${moduleId}`)}
          />
        </div>
      ) : (
        <div className="mx-auto w-full max-w-5xl space-y-5 px-4 py-6 sm:px-8">
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Modules</p>
                <p className="mt-1 text-xl font-semibold text-foreground">{sortedModules.length}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Completed</p>
                <p className="mt-1 text-xl font-semibold" style={{ color: DASH_BLUE_TEXT }}>{completedCount}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Points</p>
                <p className="mt-1 text-xl font-semibold text-foreground">{earnedPoints} / {totalPoints}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">Progress</p>
                <p className="mt-1 text-xl font-semibold" style={{ color: DASH_BLUE_TEXT }}>{overallPct}%</p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {sortedModules.map((mod, i) => {
              const isDone = mod.progress_status === 'completed';
              const isActive = mod.id === nextModule?.id;
              const isLocked = !isDone && !isActive;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => {
                    if (!isLocked) router.push(`/hatch/learn/modules/${mod.id}`);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-left transition-colors hover:bg-muted/30 disabled:cursor-not-allowed"
                  disabled={isLocked}
                  style={isActive ? { borderColor: DASH_BLUE_BORDER, background: DASH_BLUE_SUBTLE } : undefined}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-xs font-semibold">
                      {isDone ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : isLocked ? <Lock className="h-3.5 w-3.5 text-muted-foreground" /> : String(i + 1).padStart(2, '0')}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{mod.title}</p>
                      <p className="text-xs text-muted-foreground">
                        Module {i + 1} · {mod.blocks_total ?? 0} blocks · {(i + 1) * 25} pts
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {isDone && <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-600">Done</span>}
                    {isActive && <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: DASH_BLUE_TEXT }}>Next</span>}
                    {!isLocked ? <ChevronRight className="h-4 w-4 text-muted-foreground" /> : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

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