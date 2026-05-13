'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, LayoutDashboard } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { getProgress, type ProgressOverview } from '@/features/hatch-learning/api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { HatchLearnHomeSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { WorkspaceNotificationsIconLink } from '@/components/layout/WorkspaceNotificationsIconLink';
import { WorkspaceSettingsIconLink } from '@/components/layout/WorkspaceSettingsIconLink';
import { SalesModuleCardsGrid } from '@/features/hatch-learning/components/SalesModuleCardsGrid';

const DASH_BLUE_TEXT = 'var(--sn-dash-text-brand)';
const DASH_BLUE_SUBTLE = 'var(--sn-dash-brand-subtle)';
const DASH_BLUE_BORDER = 'var(--sn-dash-brand-border)';

const DASH_BUTTON_CLASS = cn(
  'border-0 !bg-[color:var(--sn-dash-brand)] !text-white',
  'shadow-[0_2px_10px_rgba(79,142,247,0.35)]',
  'hover:!bg-[color:var(--sn-dash-brand-hover)] hover:!text-white hover:shadow-[0_4px_14px_rgba(79,142,247,0.4)] hover:opacity-100',
  'focus-visible:ring-[color:var(--sn-dash-brand)]',
);

// Adjust this to match whatever value your API returns for a completed module.
// Add a console.log(sortedModules) to check if unsure.
const COMPLETED_STATUS = 'completed';

export default function HatchLearnOverviewPage() {
  const router = useRouter();
  const [progress, setProgress] = useState<ProgressOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [moduleFilter, setModuleFilter] = useState<'all' | 'new' | 'completed' | 'left'>('all');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      const res = await getProgress();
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
  }, []);

  const sortedModules = useMemo(
    () => [...(progress?.modules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [progress?.modules],
  );

  // DEBUG — remove once fixed
  useEffect(() => {
    if (sortedModules.length === 0) return;
    console.log('full module 1:', JSON.stringify(sortedModules[0], null, 2));
    console.log('full module 2:', JSON.stringify(sortedModules[1], null, 2));
    console.log(
      'left modules:',
      sortedModules
        .filter((m) => m.progress_status !== 'completed')
        .map((m) => ({ title: m.title, status: m.progress_status })),
    );
  }, [sortedModules]);

  const hasCourse = Boolean(progress && progress.total_modules > 0);

  // "Newly added" = last 4 modules by order_index that are NOT yet completed
  const recentlyAddedModules = useMemo(() => {
    return [...sortedModules]
      .sort((a, b) => b.order_index - a.order_index)
      .slice(0, 4)
      .filter((m) => m.progress_status !== COMPLETED_STATUS)
      .sort((a, b) => a.order_index - b.order_index);
  }, [sortedModules]);

  const filteredModules = useMemo(() => {
    if (moduleFilter === 'all') {
      return sortedModules;
    }
    if (moduleFilter === 'completed') {
      return sortedModules.filter((m) => m.progress_status === COMPLETED_STATUS);
    }
    if (moduleFilter === 'new') {
      return recentlyAddedModules;
    }
    // 'left' — all modules not yet completed
    return sortedModules.filter((m) => m.progress_status !== COMPLETED_STATUS);
  }, [moduleFilter, sortedModules, recentlyAddedModules]);

  if (loading)
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <HatchLearnHomeSkeleton />
      </HatchLearnDashboardShell>
    );

  if (error)
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      </HatchLearnDashboardShell>
    );

  if (!hasCourse)
    return (
      <HatchLearnDashboardShell innerClassName="flex items-center justify-center py-20">
        <div className="max-w-sm text-center">
          <div
            className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border"
            style={{ borderColor: DASH_BLUE_BORDER, background: DASH_BLUE_SUBTLE }}
          >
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

  return (
    <HatchLearnDashboardShell innerClassName="pb-10">
      <div className="w-full space-y-4 pt-0">
        <div className="flex flex-wrap items-start justify-between gap-3 px-1">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">Course</p>
            <h1 className="mt-1.5 text-balance text-[26px] font-bold leading-[1.08] tracking-[-0.035em] text-[color:var(--t1)] sm:text-[30px]">
              {progress?.course_title || 'Sales Fundamentals'}
            </h1>
          </div>
          <div className="mt-0.5 flex shrink-0 items-center gap-2">
            <WorkspaceNotificationsIconLink />
            <WorkspaceSettingsIconLink />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-1">
          {[
            { id: 'all' as const, label: 'Course map' },
            { id: 'new' as const, label: 'Newly Added' },
            { id: 'completed' as const, label: 'Completed' },
            { id: 'left' as const, label: 'Remaining' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setModuleFilter(tab.id)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors',
                moduleFilter === tab.id
                  ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/14 text-[color:var(--t1)]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filteredModules.length ? (
          <div className="pt-5">
            <SalesModuleCardsGrid
              modules={filteredModules}
              allModules={sortedModules}
              showRoad={moduleFilter === 'all'}
              onOpenModule={(moduleId) => router.push(`/hatch/learn/modules/${moduleId}`)}
            />
          </div>
        ) : (
          <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-8 text-center text-[12px] text-[color:var(--t3)]">
            No modules in this filter.
          </div>
        )}
      </div>
    </HatchLearnDashboardShell>
  );
}