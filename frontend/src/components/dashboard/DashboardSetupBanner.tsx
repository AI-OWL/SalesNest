'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronDown, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ChecklistItemData } from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';

type Props = {
  workspaceKey: string;
  completedCount: number;
  totalCount: number;
  checklistItems: ChecklistItemData[];
  nextStep: ChecklistItemData | undefined;
};

function dismissKey(workspaceKey: string) {
  return `sn_setup_dismissed_${workspaceKey}`;
}

export function DashboardSetupBanner({
  workspaceKey,
  completedCount,
  totalCount,
  checklistItems,
  nextStep,
}: Props) {
  const router = useRouter();
  const [dismissed, setDismissed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(dismissKey(workspaceKey)) === '1') setDismissed(true);
    } catch {
      /* ignore */
    }
  }, [workspaceKey]);

  if (dismissed || totalCount === 0) return null;

  const remaining = Math.max(0, totalCount - completedCount);
  const pct = Math.round((completedCount / totalCount) * 100);

  const dismiss = () => {
    try {
      localStorage.setItem(dismissKey(workspaceKey), '1');
    } catch {
      /* ignore */
    }
    setDismissed(true);
  };

  const goToStep = (route: string) => {
    setOpen(false);
    router.push(route);
  };

  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          'flex min-h-[44px] flex-wrap items-center gap-2 rounded-[10px] border px-3 py-2.5 sm:gap-3 sm:px-4',
          'border-amber-500/25 bg-amber-500/[0.08] dark:border-amber-400/20 dark:bg-amber-500/[0.06]',
        )}
      >
        <div className="min-w-0 flex-1">
          <span className="text-[13px] font-medium text-foreground">
            {remaining} step{remaining === 1 ? '' : 's'} until training begins
          </span>
          <span className="ml-2 text-[11px] text-muted-foreground">
            {completedCount}/{totalCount} complete
          </span>
        </div>

        <div className="flex h-1 w-[120px] max-w-full shrink-0 items-center gap-1.5 sm:w-[140px]">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-amber-500/15">
            <div
              className="h-full rounded-full bg-amber-500 transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-[10px] font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {pct}%
          </span>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={open}
          className="h-8 shrink-0 text-xs text-foreground hover:bg-amber-500/10"
          onClick={() => setOpen((v) => !v)}
        >
          Checklist
          <ChevronDown
            className={cn('ml-1 h-3.5 w-3.5 opacity-70 transition-transform', open && 'rotate-180')}
          />
        </Button>

        {nextStep && !open ? (
          <button
            type="button"
            className="inline-flex shrink-0 items-center rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
            onClick={() => goToStep(nextStep.route)}
          >
            Continue setup
          </button>
        ) : null}

        <button
          type="button"
          className="ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-amber-500/10 hover:text-foreground"
          aria-label="Dismiss setup reminder"
          onClick={dismiss}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {open ? (
        <div
          className={cn(
            'rounded-[10px] border px-4 py-4 text-foreground',
            'border-amber-500/25 bg-amber-500/[0.08] dark:border-amber-400/20 dark:bg-amber-500/[0.06]',
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground">Setup checklist</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {completedCount} of {totalCount} complete
              </p>
            </div>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {pct}%
            </span>
          </div>

          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-amber-500/15">
            <div
              className="h-full rounded-full bg-amber-500 transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>

          <ul className="mt-4 max-h-[min(50vh,280px)] space-y-2 overflow-y-auto text-sm">
            {checklistItems.map((item) => (
              <li key={item.key} className="list-none">
                <button
                  type="button"
                  onClick={() => goToStep(item.route)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
                    item.completed
                      ? 'border-emerald-500/25 bg-emerald-500/5 hover:bg-emerald-500/10'
                      : nextStep?.key === item.key
                        ? 'border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10'
                        : 'border-border/60 opacity-60 hover:opacity-80',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                      item.completed
                        ? 'bg-emerald-500 text-white'
                        : nextStep?.key === item.key
                          ? 'bg-amber-500 text-white'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
                    )}
                  >
                    {item.completed ? <Check className="h-4 w-4" aria-hidden /> : item.order}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{item.label}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {item.completed ? 'Complete' : nextStep?.key === item.key ? 'Next step' : 'Queued'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {nextStep ? (
            <button
              type="button"
              className="mt-4 inline-flex h-9 w-full items-center justify-center rounded-lg bg-[color:var(--blue)] px-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
              onClick={() => goToStep(nextStep.route)}
            >
              Continue setup
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
