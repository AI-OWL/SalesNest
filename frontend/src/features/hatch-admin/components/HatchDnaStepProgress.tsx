'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DnaStepDef {
  id: string;
  label: string;
}

interface HatchDnaStepProgressProps {
  steps: DnaStepDef[];
  currentId: string;
  completedIds: Set<string>;
  onStepSelect?: (id: string) => void;
}

export function HatchDnaStepProgress({
  steps,
  currentId,
  completedIds,
  onStepSelect,
}: HatchDnaStepProgressProps) {
  const total = steps.length;
  const completedCount = steps.filter((s) => completedIds.has(s.id)).length;
  const pct = total > 0 ? (completedCount / total) * 100 : 0;

  return (
    <div className="rounded-xl border border-border bg-card/80 overflow-visible">
      <div className="px-4 py-3 sm:px-5 border-b border-border/80 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap shrink-0">
            {completedCount} of {total} complete
          </span>
          <div className="flex-1 h-1 rounded-full bg-muted overflow-hidden min-h-[4px]">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        <div className="flex items-center gap-0 overflow-x-auto pb-1 scrollbar-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {steps.map((step, i) => {
            const done = completedIds.has(step.id);
            const current = step.id === currentId;
            return (
              <div key={step.id} className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => onStepSelect?.(step.id)}
                  disabled={!onStepSelect}
                  className={cn(
                    'flex items-center gap-2 pr-1 rounded-lg -m-1 p-1 text-left transition-colors',
                    onStepSelect && 'hover:bg-muted/60 cursor-pointer',
                    !onStepSelect && 'cursor-default',
                  )}
                >
                  <div
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-semibold transition-colors',
                      done && 'bg-emerald-500/15 border-emerald-500 text-emerald-600 dark:text-emerald-400',
                      current &&
                        !done &&
                        'border-primary text-primary bg-primary/10',
                      !done && !current && 'border-border text-muted-foreground bg-background',
                    )}
                  >
                    {done ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : i + 1}
                  </div>
                  <span
                    className={cn(
                      'text-xs whitespace-nowrap',
                      current ? 'text-foreground font-medium' : 'text-muted-foreground',
                    )}
                  >
                    {step.label}
                  </span>
                </button>
                {i < steps.length - 1 && (
                  <div className="w-6 sm:w-8 h-px bg-border shrink-0 mx-1" aria-hidden />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
