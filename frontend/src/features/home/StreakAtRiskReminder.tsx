'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Bell, ChevronRight, Flame, Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { cn } from '@/lib/utils';

/** Session key: dismissed for this specific streak deadline (ISO string from API). */
const STORAGE_KEY = 'sn-streak-at-risk-dismissed-deadline';

/** Show when this much or less remains before `streak_ends_at` (server: next UTC day start). */
const REMINDER_WINDOW_MS = 8 * 60 * 60 * 1000;

const TICK_MS = 60_000;

function formatRemaining(ms: number): string {
  if (ms <= 0) return 'very soon';
  const totalMin = Math.max(1, Math.ceil(ms / 60_000));
  if (totalMin < 60) {
    return `${totalMin} minute${totalMin === 1 ? '' : 's'}`;
  }
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (m === 0) return `${h} hour${h === 1 ? '' : 's'}`;
  return `${h}h ${m}m`;
}

export function StreakAtRiskReminder() {
  const { user, role, initialized: authInitialized } = useAuthStore();
  const { summary: storeSummary } = useGamificationStore();
  const [open, setOpen] = useState(false);

  const { data: trainingDash } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: ({ signal }) => getTrainingDashboard(signal),
    enabled: Boolean(user?.id && authInitialized && role === 'salesrep'),
    staleTime: 60_000,
  });

  const summary = trainingDash?.gamification ?? storeSummary;
  const streak = summary?.streak_current ?? 0;
  const endsAt = summary?.streak_ends_at ?? null;

  const evaluate = useCallback(() => {
    if (typeof window === 'undefined' || role !== 'salesrep') {
      setOpen(false);
      return;
    }
    if (streak <= 0 || !endsAt) {
      setOpen(false);
      return;
    }
    const endMs = new Date(endsAt).getTime();
    if (Number.isNaN(endMs)) {
      setOpen(false);
      return;
    }
    const left = endMs - Date.now();
    if (left <= 0) {
      setOpen(false);
      return;
    }
    if (left > REMINDER_WINDOW_MS) {
      setOpen(false);
      return;
    }
    if (sessionStorage.getItem(STORAGE_KEY) === endsAt) {
      setOpen(false);
      return;
    }
    setOpen(true);
  }, [role, streak, endsAt]);

  useEffect(() => {
    evaluate();
    const id = window.setInterval(evaluate, TICK_MS);
    return () => window.clearInterval(id);
  }, [evaluate]);

  const dismiss = () => {
    if (endsAt && typeof window !== 'undefined') {
      sessionStorage.setItem(STORAGE_KEY, endsAt);
    }
    setOpen(false);
  };

  if (role !== 'salesrep') return null;

  const leftMs = endsAt ? new Date(endsAt).getTime() - Date.now() : 0;
  const remainingLabel = leftMs > 0 && !Number.isNaN(leftMs) ? formatRemaining(leftMs) : 'soon';

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) dismiss();
        else setOpen(true);
      }}
    >
      <DialogContent
        showCloseButton
        overlayClassName="bg-black/55 backdrop-blur-[3px] supports-backdrop-filter:backdrop-blur-md data-open:animate-in data-open:fade-in-0"
        className={cn(
          'grid max-h-[min(92vh,640px)] max-w-[min(calc(100vw-1.25rem),560px)] gap-0 overflow-hidden rounded-2xl p-0',
          'border border-[color:color-mix(in_oklab,white_12%,var(--line2))] bg-[color:var(--s1)] text-[color:var(--t1)]',
          'shadow-[0_24px_80px_rgba(0,0,0,0.55),0_0_0_1px_rgba(255,255,255,0.04)_inset]',
          'ring-0 sm:max-w-[560px]',
          '[&_[data-slot=dialog-close]]:absolute [&_[data-slot=dialog-close]]:right-3 [&_[data-slot=dialog-close]]:top-3',
          '[&_[data-slot=dialog-close]_button]:h-9 [&_[data-slot=dialog-close]_button]:w-9 [&_[data-slot=dialog-close]_button]:rounded-full',
          '[&_[data-slot=dialog-close]_button]:text-[color:var(--t2)] [&_[data-slot=dialog-close]_button]:hover:bg-white/[0.08] [&_[data-slot=dialog-close]_button]:hover:text-[color:var(--t1)]',
        )}
      >
        <div
          className="h-1.5 w-full shrink-0 bg-gradient-to-r from-amber-500/90 via-orange-400 to-amber-600/75"
          aria-hidden
        />

        <DialogHeader className="space-y-0 border-b border-[color:color-mix(in_oklab,white_8%,transparent)] px-6 pb-5 pt-6 text-left sm:px-7 sm:pb-6 sm:pt-7">
          <div className="flex gap-4 pr-10 sm:pr-12">
            <div
              className={cn(
                'flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl',
                'bg-gradient-to-br from-orange-500/35 via-orange-500/15 to-amber-950/20',
                'text-orange-200 shadow-[0_10px_28px_-10px_rgba(251,146,60,0.55)]',
                'ring-1 ring-inset ring-orange-400/35',
              )}
              aria-hidden
            >
              <Flame className="size-7" strokeWidth={1.75} />
            </div>
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-orange-200/95 ring-1 ring-orange-400/25">
                  <Sparkles className="size-3 opacity-90" aria-hidden />
                  Streak
                </span>
              </div>
              <DialogTitle className="text-[clamp(1.15rem,2.8vw,1.35rem)] font-bold leading-[1.15] tracking-[-0.03em] text-[color:var(--t1)]">
                Keep your streak going
              </DialogTitle>
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1 text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">
                  {streak}-day streak
                </span>
                <span className="inline-flex items-center rounded-lg border border-[color:var(--bb)] bg-[color:var(--blue)]/10 px-2.5 py-1 text-[12px] font-semibold tabular-nums text-[color:var(--blue)]">
                  {remainingLabel} left
                </span>
              </div>
              <DialogDescription asChild>
                <p className="text-[13px] leading-relaxed text-[color:var(--t2)] [text-wrap:pretty]">
                  Run a <strong className="font-semibold text-[color:var(--t1)]">scored practice session</strong> or move a{' '}
                  <strong className="font-semibold text-[color:var(--t1)]">training module</strong> forward so your streak
                  stays intact.
                </p>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="px-6 py-4 sm:px-7">
          <div className="rounded-xl border border-[color:color-mix(in_oklab,white_6%,var(--line2))] bg-[color:var(--s2)]/35 px-4 py-3.5">
            <p className="text-center text-[12px] leading-relaxed text-[color:var(--t2)] sm:text-left">
              <span className="font-medium text-[color:var(--t1)]/90">Short sessions count.</span>{' '}
              Pick whichever fits your schedule right now.
            </p>
          </div>
        </div>

        <div
          className={cn(
            'flex flex-col gap-3 border-t border-[color:color-mix(in_oklab,white_8%,transparent)]',
            'bg-[color:color-mix(in_oklab,var(--s2)_92%,transparent)] px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-7',
          )}
        >
          <Button
            type="button"
            variant="ghost"
            onClick={dismiss}
            className={cn(
              'group order-3 h-auto min-h-10 w-full justify-center gap-2 rounded-xl px-4 py-2.5 sm:order-1 sm:h-10 sm:w-auto sm:min-w-0 sm:justify-start sm:px-3.5',
              'border border-[color:color-mix(in_oklab,white_8%,var(--line2))] bg-transparent text-[13px] font-semibold text-[color:var(--t2)]',
              'shadow-none transition-[color,background-color,border-color,box-shadow]',
              'hover:border-[color:rgba(255,255,255,0.12)] hover:bg-[color:var(--s3)]/60 hover:text-[color:var(--t1)]',
              'focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s1)]',
            )}
          >
            <Bell
              className="size-4 shrink-0 text-[color:var(--t2)] opacity-85 transition-colors group-hover:text-[color:var(--t1)]"
              aria-hidden
            />
            <span>Remind me later</span>
          </Button>
          <div className="flex w-full flex-col gap-2 sm:order-2 sm:w-auto sm:flex-row sm:justify-end sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="default"
              className={cn(
                'h-10 w-full justify-center gap-1.5 rounded-xl border-[color:var(--line2)] bg-[color:var(--s2)] text-[13px] font-semibold',
                'text-[color:var(--t1)] shadow-sm transition-colors',
                'hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)] sm:min-w-[160px] sm:w-auto',
              )}
              asChild
            >
              <Link href="/home#rep-course-map" className="inline-flex items-center justify-center gap-1.5" onClick={dismiss}>
                Training modules
                <ChevronRight className="size-4 opacity-70" aria-hidden />
              </Link>
            </Button>
            <Button
              type="button"
              size="default"
              className={cn(
                'h-10 w-full justify-center gap-1.5 rounded-xl border-0 bg-[color:var(--blue)] text-[13px] font-semibold text-white shadow-[0_6px_20px_-6px_rgba(59,130,246,0.55)]',
                'transition-colors hover:bg-[color:var(--blue-h)] sm:min-w-[168px] sm:w-auto',
              )}
              asChild
            >
              <Link href="/training" className="inline-flex items-center justify-center gap-1.5" onClick={dismiss}>
                Practice session
                <ChevronRight className="size-4 opacity-90" aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
