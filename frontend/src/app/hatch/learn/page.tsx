'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Flame, LayoutDashboard, Trophy, Zap } from 'lucide-react';
import { getProgress, type ModuleSummary, type ProgressOverview } from '@/features/hatch-learning/api';
import {
  SALES_BUILDINGS,
  getSalesBuilding,
  type BuildingVariant,
} from '@/features/hatch-course-rooms/components/pipelineBuildings';
import { Button } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { cn } from '@/lib/utils';
import { HatchLearnHomeSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import {
  LB_CARD_OUTER,
  LB_PRIMARY_CTA_SHADOW,
} from '@/lib/hatchLearnDashboardChrome';

/* ─── Module subtitle copy ───────────────────────────────────────────────── */
const MODULE_SUBTITLES: Record<number, string> = {
  0: 'Know your battlefield',
  1: 'Own your position',
  2: 'Find your ideal buyer',
  3: 'Tell the story',
  4: 'Uncover the need',
  5: 'Solve what hurts',
  6: 'Seal the deal',
  7: 'Build real connection',
  8: 'Stay on their radar',
  9: 'The final test',
};

/* ─── Dashed vertical connector between building nodes ───────────────────── */
function PathConnector({ done }: { done: boolean }) {
  return (
    <div
      aria-hidden
      className="mx-auto w-px"
      style={{
        height: 56,
        background: `repeating-linear-gradient(to bottom,${
          done ? 'hsl(var(--primary))' : 'hsl(var(--border))'
        } 0,${
          done ? 'hsl(var(--primary))' : 'hsl(var(--border))'
        } 5px,transparent 5px,transparent 11px)`,
        opacity: done ? 0.7 : 0.45,
      }}
    />
  );
}

/* ─── Single module node ─────────────────────────────────────────────────── */
function ModuleNode({
  mod,
  index,
  isRight,
  isDone,
  isActive,
  isLocked,
  variant,
  blocksDone,
  blocksTotal,
}: {
  mod: ModuleSummary;
  index: number;
  isRight: boolean;
  isDone: boolean;
  isActive: boolean;
  isLocked: boolean;
  variant: BuildingVariant;
  blocksDone: number;
  blocksTotal: number;
}) {
  const Building = getSalesBuilding(index);
  const subtitle = MODULE_SUBTITLES[index] ?? '';
  const href     = isLocked ? undefined : `/hatch/learn/modules/${mod.id}`;
  const modPct   = blocksTotal > 0 ? Math.round((blocksDone / blocksTotal) * 100) : 0;

  const textBlock = (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-col gap-1',
        isRight ? 'items-end text-right' : 'items-start text-left',
      )}
    >
      <span
        className="text-[10px] font-bold uppercase tracking-widest"
        style={{ color: isDone ? 'hsl(var(--primary))' : isActive ? 'hsl(var(--primary)/0.8)' : 'hsl(var(--border))' }}
      >
        Level {index + 1}{isDone ? ' · Done' : isActive ? ' · In progress' : ''}
      </span>

      <span
        className="text-base font-bold leading-snug"
        style={{ color: isDone || isActive ? 'hsl(var(--foreground))' : 'hsl(var(--border))' }}
      >
        {mod.title}
      </span>

      <span
        className="text-xs"
        style={{ color: isDone ? 'hsl(var(--primary))' : isActive ? 'hsl(var(--primary)/0.7)' : 'hsl(var(--border)/0.5)' }}
      >
        {subtitle}
      </span>

      {/* progress bar for active module */}
      {isActive && blocksTotal > 0 && (
        <div className="mt-1 w-full max-w-[140px]">
          <ProgressBar value={modPct} height={3} color="hsl(var(--primary))" squareTrack />
        </div>
      )}

      {/* CTA buttons */}
      {isActive && (
        <Button
          asChild
          size="sm"
          className={cn('mt-2 h-8 rounded-full px-4 text-xs font-semibold', LB_PRIMARY_CTA_SHADOW)}
        >
          <Link href={href!}>Enter →</Link>
        </Button>
      )}
      {isDone && (
        <Link
          href={href!}
          className="mt-1.5 text-xs font-semibold text-primary hover:underline"
        >
          Review ↗
        </Link>
      )}
    </div>
  );

  const buildingEl = (
    <div
      className={cn(
        'shrink-0 transition-transform duration-200',
        isLocked ? 'opacity-20' : isActive ? 'cursor-pointer hover:scale-[1.03]' : 'cursor-pointer hover:scale-[1.02]',
      )}
      onClick={() => href && (window.location.href = href)}
      role={href ? 'button' : undefined}
      tabIndex={href ? 0 : -1}
      onKeyDown={(e) => { if (e.key === 'Enter' && href) window.location.href = href; }}
      aria-label={isLocked ? undefined : mod.title}
    >
      <Building variant={variant} />
    </div>
  );

  return (
    <div
      className="flex w-full max-w-[520px] items-center gap-5"
      style={{ flexDirection: isRight ? 'row-reverse' : 'row' }}
    >
      {textBlock}
      {buildingEl}
    </div>
  );
}

/* ─── Main page ──────────────────────────────────────────────────────────── */
export default function HatchLearnOverviewPage() {
  const role = useAuthStore((s) => s.role);
  const user = useAuthStore((s) => s.user);

  const [progress, setProgress]   = useState<ProgressOverview | null>(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [lbPreview, setLbPreview] = useState<{ rank: number; total: number } | null>(null);
  const [lbMe, setLbMe]           = useState<{ xp: number; streak: number } | null>(null);

  /* ── data fetching ── */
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

  useEffect(() => {
    if (!progress?.total_modules || role !== 'salesrep') { setLbPreview(null); setLbMe(null); return; }
    let cancelled = false;
    (async () => {
      const res = await api.get<{ user_id: string; rank: number; hatch_xp: number; streak: number }[]>('/api/hatch/leaderboard');
      if (cancelled || !res.data || res.error) { setLbPreview(null); setLbMe(null); return; }
      const me = user?.id ? res.data.find((r) => r.user_id === user.id) : undefined;
      if (me) { setLbPreview({ rank: me.rank, total: res.data.length }); setLbMe({ xp: me.hatch_xp, streak: me.streak }); }
      else    { setLbPreview(null); setLbMe(null); }
    })();
    return () => { cancelled = true; };
  }, [progress?.total_modules, role, user?.id]);

  /* ── derived values ── */
  const sortedModules = useMemo(
    () => [...(progress?.modules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [progress?.modules],
  );
  const nextModule  = useMemo(() => sortedModules.find((m) => m.progress_status !== 'completed'), [sortedModules]);
  const allComplete = useMemo(
    () => Boolean(progress?.total_modules && progress.completed_modules >= progress.total_modules),
    [progress],
  );

  const pct           = progress ? Math.round(progress.progress_percent) : 0;
  const hasCourse     = Boolean(progress && progress.total_modules > 0);
  const displayXp     = lbMe?.xp     ?? (progress ? progress.completed_modules * 100 : 0);
  const displayStreak = lbMe?.streak ?? 0;

  /* ── next module block-level progress ── */
  const nextExt = nextModule as (ModuleSummary & { blocks_completed?: number; blocks_total?: number }) | undefined;
  const nextBlocksDone  = nextExt?.blocks_completed ?? 0;
  const nextBlocksTotal = nextExt?.blocks_total     ?? 0;
  const nextModPct      = nextBlocksTotal > 0 ? Math.round((nextBlocksDone / nextBlocksTotal) * 100) : 0;

  /* ── early returns ── */
  if (loading) return (
    <HatchLearnDashboardShell innerClassName="py-6">
      <HatchLearnHomeSkeleton />
    </HatchLearnDashboardShell>
  );

  if (error) return (
    <HatchLearnDashboardShell innerClassName="py-6">
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>
    </HatchLearnDashboardShell>
  );

  if (!hasCourse) return (
    <HatchLearnDashboardShell innerClassName="flex items-center justify-center py-20">
      <div className="max-w-sm text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10">
          <BookOpen className="h-7 w-7 text-primary" />
        </div>
        <p className="text-lg font-semibold text-foreground">No modules assigned yet</p>
        <p className="mx-auto mt-2 text-sm leading-relaxed text-muted-foreground">
          Training is assigned by your admin. Once enrolled, modules appear here.
        </p>
        <Button asChild className="mt-6 rounded-xl">
          <Link href="/hatch/learn/training">
            <LayoutDashboard className="mr-2 h-4 w-4" />My training
          </Link>
        </Button>
      </div>
    </HatchLearnDashboardShell>
  );

  const assignmentMeta = [
    progress!.assigned_by && `Assigned by ${progress!.assigned_by}`,
    progress!.due_date && `Due ${new Date(progress!.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
  ].filter(Boolean).join(' · ') || null;

  return (
    <HatchLearnDashboardShell>
      {/*
        Two-column layout:
        - Left  : sticky info card (matches Brilliant reference)
        - Right : scrollable vertical building path
        Full width of the shell, no extra outer centering wrapper.
      */}
      <div className="flex min-h-screen w-full gap-8 pt-6 pb-20 lg:gap-12">

        {/* ══ LEFT INFO CARD ══════════════════════════════════════════════ */}
        <div className="w-[300px] shrink-0">
          <div className={cn(LB_CARD_OUTER, 'sticky top-6 flex flex-col gap-5 p-6')}>
            {/* shimmer line */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent" aria-hidden />

            {/* eyebrow + title */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.16em] text-primary">Sales Track</p>
              {assignmentMeta && (
                <p className="mt-0.5 text-[10px] text-muted-foreground">{assignmentMeta}</p>
              )}
              <h1 className="mt-2 text-xl font-extrabold leading-tight text-foreground">
                {progress!.course_title}
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                From company context to closing — master every stage of the modern B2B sales conversation.
              </p>
            </div>

            {/* divider */}
            <div className="h-px bg-border" />

            {/* meta row */}
            <div className="grid grid-cols-3 divide-x divide-border">
              {[
                { val: progress!.total_modules,     lbl: 'Modules'  },
                { val: displayXp.toLocaleString(),   lbl: 'XP earned'},
                { val: lbPreview ? `#${lbPreview.rank}` : '—', lbl: 'Rank' },
              ].map(({ val, lbl }) => (
                <div key={lbl} className="flex flex-col items-center gap-0.5 px-2 py-1">
                  <span className="text-lg font-extrabold text-foreground">{val}</span>
                  <span className="text-[10px] text-muted-foreground">{lbl}</span>
                </div>
              ))}
            </div>

            {/* divider */}
            <div className="h-px bg-border" />

            {/* overall progress */}
            <div>
              <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
                <span>{progress!.completed_modules} of {progress!.total_modules} complete</span>
                <span className="font-bold text-primary">{pct}%</span>
              </div>
              <ProgressBar value={Math.min(100, Math.max(0, pct))} height={5} color="hsl(var(--primary))" squareTrack />
            </div>

            {/* streak */}
            {displayStreak > 0 && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                {displayStreak}-day streak
              </div>
            )}

            {/* currently on */}
            {nextModule && !allComplete && (
              <div className="rounded-xl border border-primary/30 bg-primary/[0.04] p-4">
                <p className="mb-2 text-[9px] font-bold uppercase tracking-[.16em] text-primary">Currently on</p>
                <p className="text-sm font-bold text-foreground">{nextModule.title}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Module {(nextModule.order_index ?? 0) + 1}
                  {nextBlocksTotal > 0 ? ` · ${nextModPct}% through` : ' · Just started'}
                </p>
                {nextBlocksTotal > 0 && (
                  <div className="mt-2">
                    <ProgressBar value={nextModPct} height={3} color="hsl(var(--primary))" squareTrack />
                  </div>
                )}
              </div>
            )}

            {/* all complete */}
            {allComplete && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
                <p className="text-xl">🎉</p>
                <p className="mt-1 text-sm font-bold text-emerald-400">Floor complete!</p>
              </div>
            )}

            {/* CTA */}
            <Button
              asChild
              className={cn('w-full rounded-xl', LB_PRIMARY_CTA_SHADOW)}
            >
              <Link href={nextModule ? `/hatch/learn/modules/${nextModule.id}` : '/hatch/learn/training'}>
                {allComplete ? 'View training →' : 'Continue →'}
              </Link>
            </Button>
          </div>
        </div>

        {/* ══ RIGHT PATH COLUMN ════════════════════════════════════════════ */}
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="mb-8 text-sm font-semibold text-muted-foreground">Your path</p>

          {/* Building path */}
          <div className="flex flex-col items-center gap-0">
            {sortedModules.map((mod, i) => {
              const isDone   = mod.progress_status === 'completed';
              const isActive = nextModule?.id === mod.id;
              const isLocked = !isDone && !isActive;
              const variant: BuildingVariant = isDone ? 'completed' : isActive ? 'active' : 'locked';
              const isRight  = i % 2 === 1;

              const ext = mod as ModuleSummary & { blocks_completed?: number; blocks_total?: number };
              const blocksDone  = ext.blocks_completed ?? 0;
              const blocksTotal = ext.blocks_total     ?? 0;

              return (
                <div key={mod.id} className="flex w-full flex-col items-center">
                  <ModuleNode
                    mod={mod}
                    index={i}
                    isRight={isRight}
                    isDone={isDone}
                    isActive={isActive}
                    isLocked={isLocked}
                    variant={variant}
                    blocksDone={blocksDone}
                    blocksTotal={blocksTotal}
                  />
                  {i < sortedModules.length - 1 && (
                    <PathConnector done={isDone} />
                  )}
                </div>
              );
            })}
          </div>

          {/* all complete banner */}
          {allComplete && (
            <div className="mt-10 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.08] px-8 py-8 text-center">
              <p className="text-3xl">🎉</p>
              <p className="mt-3 text-lg font-bold text-foreground">Floor complete!</p>
              <p className="mt-2 text-sm text-emerald-400">
                You've walked the entire floor. Your voice certification is now unlocked.
              </p>
              <Button asChild className={cn('mt-5 rounded-xl', LB_PRIMARY_CTA_SHADOW)}>
                <Link href="/hatch/learn/training">View certification →</Link>
              </Button>
            </div>
          )}
        </div>

      </div>
    </HatchLearnDashboardShell>
  );
}