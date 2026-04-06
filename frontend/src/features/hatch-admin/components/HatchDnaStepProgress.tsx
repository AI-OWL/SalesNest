'use client';

// NOTE: This component is no longer used as a standalone — the step tabs
// are now built directly into CompanyDnaPage. This file is kept as a
// stub to avoid import errors from any other consumers.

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
    <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
      <div className="border-b border-border/80 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3 mb-3">
          <span className="text-xs font-medium text-muted-foreground shrink-0">
            {completedCount} of {total} complete
          </span>
          <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
            <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="flex gap-1">
          {steps.map((step, i) => {
            const done = completedIds.has(step.id);
            const current = step.id === currentId;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => onStepSelect?.(step.id)}
                className={cn(
                  'flex flex-1 items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-medium transition-all',
                  current ? 'bg-background text-foreground shadow-sm border border-border/60' : 'text-muted-foreground hover:text-foreground hover:bg-background/60'
                )}
              >
                <span className={cn(
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                  done ? 'bg-success text-white' : current ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'
                )}>
                  {done ? <Check className="h-3 w-3" strokeWidth={2.5} /> : i + 1}
                </span>
                <span className="hidden sm:inline">{step.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}