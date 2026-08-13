'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Flame } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { pickAuthoritativeGamification } from '@/features/gamification/pickAuthoritativeGamification';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { cn } from '@/lib/utils';

/** Session key: dismissed for this specific streak deadline (ISO string from API). */
const STORAGE_KEY = 'sn-streak-at-risk-dismissed-deadline';

/** Show when this much or less remains before `streak_ends_at` (server: next UTC day start). */
const REMINDER_WINDOW_MS = 8 * 60 * 60 * 1000;

const TICK_MS = 60_000;

function formatRemaining(ms: number): string {
  if (ms <= 0) return 'any minute now';
  const totalMin = Math.max(1, Math.ceil(ms / 60_000));
  if (totalMin < 60) {
    return `${totalMin} min`;
  }
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function streakHeadline(days: number): string {
  if (days <= 1) return "Don't let day one be day done";
  if (days < 7) return "Your streak's on the clock";
  return "That streak took work , protect it";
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

  const summary = pickAuthoritativeGamification(storeSummary, trainingDash?.gamification);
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
  const dayLabel = streak === 1 ? 'day' : 'days';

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
        overlayClassName="bg-black/35 backdrop-blur-md backdrop-saturate-100 data-open:animate-in data-open:fade-in-0"
        className={cn(
          'max-w-[min(calc(100vw-2rem),440px)] gap-0 overflow-hidden rounded-2xl p-0',
          'border-0 bg-[color:var(--s1)] text-[color:var(--t1)] backdrop-blur-none',
          'shadow-[0_20px_50px_-12px_rgba(0,0,0,0.25)]',
          'ring-0 sm:max-w-[440px]',
          '[&_[data-slot=dialog-close]]:absolute [&_[data-slot=dialog-close]]:right-4 [&_[data-slot=dialog-close]]:top-4',
          '[&_[data-slot=dialog-close]_button]:size-8 [&_[data-slot=dialog-close]_button]:rounded-lg',
          '[&_[data-slot=dialog-close]_button]:border-0 [&_[data-slot=dialog-close]_button]:bg-transparent',
          '[&_[data-slot=dialog-close]_button]:text-[color:var(--t3)] [&_[data-slot=dialog-close]_button]:hover:bg-[color:var(--s2)] [&_[data-slot=dialog-close]_button]:hover:text-[color:var(--t1)]',
        )}
      >
        <div className="space-y-5 px-7 pb-2 pt-8 pr-12">
          {/* Streak hero */}
          <div className="flex items-center gap-4">
            <div
              className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[color:var(--s2)]"
              aria-hidden
            >
              <Flame className="size-7 text-orange-500" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="text-[2rem] font-bold leading-none tracking-[-0.04em] tabular-nums text-[color:var(--t1)]">
                {streak}
              </p>
              <p className="mt-1.5 text-[13px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                {dayLabel} streak
              </p>
            </div>
          </div>

          {/* Copy */}
          <div className="space-y-2.5">
            <DialogTitle className="text-[1.125rem] font-semibold leading-[1.35] tracking-[-0.025em] text-[color:var(--t1)]">
              {streakHeadline(streak)}
            </DialogTitle>
            <p className="text-[13px] font-medium tabular-nums text-[color:var(--t2)]">
              <span className="text-[color:var(--t1)]">{remainingLabel}</span> left today
            </p>
            <DialogDescription asChild>
              <p className="max-w-[34ch] text-[13px] leading-[1.65] text-[color:var(--t2)]">
                One quick practice rep or a module check-off keeps the flame alive. Five minutes now beats
                starting over tomorrow.
              </p>
            </DialogDescription>
          </div>
        </div>

        <div className="flex flex-col gap-4 px-7 pb-7 pt-5">
          <Button
            type="button"
            className="h-11 w-full rounded-xl border-0 bg-[color:var(--blue)] text-[14px] font-semibold text-white shadow-none hover:bg-[color:var(--blue-h)]"
            asChild
          >
            <Link href="/training" onClick={dismiss}>
              Jump into practice
            </Link>
          </Button>

          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13px] leading-none">
            <Link
              href="/home#rep-course-map"
              onClick={dismiss}
              className="font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
            >
              Training modules
            </Link>
            <span className="text-[color:var(--t3)]" aria-hidden>
              ·
            </span>
            <button
              type="button"
              onClick={dismiss}
              className="font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t2)]"
            >
              Not now
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
