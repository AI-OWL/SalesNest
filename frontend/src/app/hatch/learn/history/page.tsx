'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  History as HistoryIcon,
  Mic,
  Search,
  Sparkles,
  Target,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { getProgress, type ModuleSummary, type ProgressOverview } from '@/features/hatch-learning/api';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { cn } from '@/lib/utils';
import { HatchLearnHistorySkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import {
  LB_CARD_OUTER,
  LB_PRIMARY_CTA_SHADOW,
  LB_TABLE_SHELL,
  LEARN_PAGE_TITLE,
} from '@/lib/hatchLearnDashboardChrome';

const BRAND_WELL =
  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--sn-dash-brand-border)] bg-[color:var(--sn-dash-brand-subtle)] text-[color:var(--sn-dash-text-brand)]';

type Accent = 'brand' | 'success' | 'warning';

const ACCENT_WELL: Record<Accent, string> = {
  brand: BRAND_WELL,
  success:
    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  warning:
    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400',
};

function MetricTile({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  accent: Accent;
}) {
  return (
    <div className="flex min-w-[140px] flex-1 items-center gap-3 border-b border-border/60 px-5 py-4 sm:border-b-0 sm:border-r sm:last:border-r-0">
      <div className={ACCENT_WELL[accent]}>
        <Icon className="h-4 w-4" strokeWidth={2.25} aria-hidden />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
        <p className="text-lg font-semibold tabular-nums leading-tight text-foreground">{value}</p>
      </div>
    </div>
  );
}

function MilestoneCard({ module, index }: { module: ModuleSummary; index: number }) {
  const isDone = module.progress_status === 'completed';
  const isStarted = module.blocks_completed > 0;
  const pct =
    module.blocks_total > 0 ? Math.round((module.blocks_completed / module.blocks_total) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className={cn(LB_TABLE_SHELL, 'group relative p-5 transition-colors hover:border-primary/25 sm:p-6')}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[color:var(--sn-dash-brand)]/25 to-transparent"
        aria-hidden
      />

      <div className="mb-4 flex flex-col justify-between gap-4 md:flex-row md:items-start">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Room {index + 1}
            </p>
            {isDone && (
              <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                Complete
              </span>
            )}
          </div>
          <h3 className="text-lg font-semibold tracking-tight text-foreground transition-colors group-hover:text-[color:var(--sn-dash-text-brand)]">
            {module.title}
          </h3>

          <div className="mt-2 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isDone ? 'bg-emerald-500' : isStarted ? 'bg-[color:var(--sn-dash-brand)]' : 'bg-muted-foreground/40',
                )}
              />
              {module.progress_status.replace(/_/g, ' ')}
            </div>
            {module.has_milestone_call && (
              <div className="flex items-center gap-1.5 text-xs font-medium text-[color:var(--sn-dash-text-brand)]">
                <Mic className="h-3 w-3" aria-hidden />
                Voice milestone
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-stretch gap-3 sm:items-end">
          <div className="text-right sm:min-w-[120px]">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Activity</p>
            <p className="text-sm font-semibold tabular-nums text-foreground">
              {module.blocks_completed}/{module.blocks_total}{' '}
              <span className="text-[11px] font-normal text-muted-foreground">tasks</span>
            </p>
          </div>
          <div className="w-full sm:w-44">
            <ProgressBar
              value={pct}
              height={5}
              color="var(--sn-dash-brand)"
              squareTrack
              animated={false}
            />
          </div>
          <Button
            asChild
            size="sm"
            variant="outline"
            className={cn(
              'rounded-xl border-border/80 bg-muted/30 font-semibold hover:border-[color:var(--sn-dash-brand-border)] hover:bg-[color:var(--sn-dash-brand-subtle)] dark:bg-white/[0.04]',
            )}
          >
            <Link href={`/hatch/learn/modules/${module.id}`}>Open room</Link>
          </Button>
        </div>
      </div>

      <div className="my-5 h-px bg-border/80" />

      <div className="grid grid-cols-1 gap-6 text-xs sm:grid-cols-2">
        <div>
          <p className="mb-2 font-semibold uppercase tracking-tighter text-muted-foreground">Status</p>
          <p className="leading-relaxed text-muted-foreground">
            {isDone
              ? "All activities in this room are done. You can revisit anytime for practice."
              : isStarted
                ? `You've finished ${module.blocks_completed} activities. Complete the remaining ${module.blocks_total - module.blocks_completed} to finish this room.`
                : 'Not started yet — open the room to begin.'}
          </p>
        </div>

        <div className="flex flex-col justify-end">
          <p className="mb-2 font-semibold uppercase tracking-tighter text-muted-foreground">Next step</p>
          <div
            className={cn(
              'flex items-center justify-between gap-2 rounded-xl border px-3 py-3 transition-colors',
              isDone
                ? 'border-emerald-500/20 bg-emerald-500/[0.06]'
                : 'border-[color:var(--sn-dash-brand-border)] bg-[color:var(--sn-dash-brand-subtle)]',
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              {isDone ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
              ) : (
                <Sparkles className="h-4 w-4 shrink-0 text-[color:var(--sn-dash-text-brand)]" aria-hidden />
              )}
              <span
                className={cn(
                  'truncate font-semibold',
                  isDone ? 'text-emerald-600 dark:text-emerald-400' : 'text-[color:var(--sn-dash-text-brand)]',
                )}
              >
                {isDone ? 'Review or replay' : 'Continue activities'}
              </span>
            </div>
            <ArrowRight
              className={cn(
                'h-4 w-4 shrink-0',
                isDone ? 'text-emerald-600 dark:text-emerald-400' : 'text-[color:var(--sn-dash-text-brand)]',
              )}
              aria-hidden
            />
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function HatchLearnHistoryPage() {
  const [data, setData] = useState<ProgressOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const res = await getProgress();
      if (cancelled) return;
      if (res.data) setData(res.data);
      else if (res.error) setError(res.error);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const sortedModules = useMemo(() => {
    if (!data?.modules?.length) return [];
    return [...data.modules].sort((a, b) => a.order_index - b.order_index);
  }, [data]);

  const fmtTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    if (m < 60) return `${m}m`;
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  };

  if (loading) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <HatchLearnHistorySkeleton />
      </HatchLearnDashboardShell>
    );
  }

  if (error) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <div className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      </HatchLearnDashboardShell>
    );
  }

  if (!data || data.total_modules === 0) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <div className={cn(LB_CARD_OUTER, 'border-dashed p-10 text-center')}>
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[color:var(--sn-dash-brand-border)] bg-[color:var(--sn-dash-brand-subtle)]">
            <Search className="h-7 w-7 text-[color:var(--sn-dash-text-brand)]" aria-hidden />
          </div>
          <h2 className="text-lg font-semibold text-foreground">No history yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Start a module from the floor to see progress and scores here.
          </p>
          <Button asChild className={cn('mt-6 rounded-xl', LB_PRIMARY_CTA_SHADOW)}>
            <Link href="/hatch/learn">Go to Learning home</Link>
          </Button>
        </div>
      </HatchLearnDashboardShell>
    );
  }

  const coursePct = Math.round(data.progress_percent);

  return (
    <HatchLearnDashboardShell>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 pb-16">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className={cn(LEARN_PAGE_TITLE, 'flex items-center gap-2')}>
              History & scores
              <HistoryIcon className="h-6 w-6 text-[color:var(--sn-dash-text-brand)] opacity-90" aria-hidden />
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Course progress, practice time, and each room on your floor.
            </p>
          </div>
          <Button asChild variant="outline" size="sm" className="h-10 shrink-0 rounded-xl border-border/80 font-semibold">
            <Link href="/hatch/learn">
              <Target className="mr-2 h-4 w-4 text-[color:var(--sn-dash-text-brand)]" aria-hidden />
              Learning home
            </Link>
          </Button>
        </header>

        <div className={cn(LB_CARD_OUTER, 'overflow-hidden p-0')}>
          <div className="flex flex-col divide-y divide-border/60 border-border/60 sm:flex-row sm:divide-x sm:divide-y-0">
            <MetricTile label="Course progress" value={`${coursePct}%`} icon={CheckCircle2} accent="success" />
            <MetricTile label="Practice time" value={fmtTime(data.total_time_spent_seconds)} icon={Clock} accent="warning" />
            <MetricTile label="Rooms" value={String(data.total_modules)} icon={BarChart3} accent="brand" />
          </div>

          <div className="border-t border-border/60 bg-muted/20 px-5 py-4 dark:bg-white/[0.03]">
            <div className="flex min-w-0 items-center gap-3">
              <div className={BRAND_WELL}>
                <Building2 className="h-4 w-4" aria-hidden />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  Active course
                </p>
                <p className="truncate font-semibold text-foreground">{data.course_title}</p>
              </div>
            </div>
            <div className="mt-4">
              <div className="mb-1 flex justify-end text-xs font-medium tabular-nums text-muted-foreground">
                <span>
                  {data.completed_modules} / {data.total_modules} rooms
                </span>
              </div>
              <ProgressBar value={Math.min(100, Math.max(0, coursePct))} height={6} color="var(--sn-dash-brand)" squareTrack />
            </div>
          </div>
        </div>

        <section className="space-y-5">
          <div className="flex items-center gap-4 px-1">
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Rooms</h2>
            <div className="h-px flex-1 bg-border/80" />
          </div>

          <div className="grid grid-cols-1 gap-5">
            {sortedModules.map((m, i) => (
              <MilestoneCard key={m.id} module={m} index={i} />
            ))}
          </div>
        </section>
      </div>
    </HatchLearnDashboardShell>
  );
}
