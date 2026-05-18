'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Rocket, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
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

  return (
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
        <span className="text-[10px] font-semibold tabular-nums text-amber-600 dark:text-amber-400">{pct}%</span>
      </div>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="sm" className="h-8 shrink-0 text-xs text-foreground">
            Checklist
            <ChevronDown className="ml-1 h-3.5 w-3.5 opacity-70" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(100vw-2rem,380px)] p-3" align="start">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Setup steps</p>
          <ul className="max-h-[min(60vh,320px)] space-y-2 overflow-y-auto pr-1 text-sm">
            {checklistItems.map((item) => (
              <li
                key={item.key}
                className={cn(
                  'rounded-lg border px-3 py-2',
                  item.completed
                    ? 'border-emerald-500/25 bg-emerald-500/5'
                    : nextStep?.key === item.key
                      ? 'border-amber-500/30 bg-amber-500/5'
                      : 'border-border/60 opacity-60',
                )}
              >
                <p className="font-medium text-foreground">{item.label}</p>
                {nextStep?.key === item.key && !item.completed ? (
                  <button
                    type="button"
                    className="mt-2 inline-flex items-center rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                    onClick={() => router.push(item.route)}
                  >
                    Continue
                    <Rocket className="ml-1 h-3.5 w-3.5" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>

      {nextStep ? (
        <button
          type="button"
          className="inline-flex shrink-0 items-center rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
          onClick={() => router.push(nextStep.route)}
        >
          Continue setup
          <Rocket className="ml-1 h-3.5 w-3.5" />
        </button>
      ) : null}

      <button
        type="button"
        className="ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground"
        aria-label="Dismiss setup reminder"
        onClick={dismiss}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
