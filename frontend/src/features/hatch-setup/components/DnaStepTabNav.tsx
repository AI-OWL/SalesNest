'use client';

import { cn } from '@/lib/utils';

export interface DnaStepTab {
  key: string;
  label: string;
}

/**
 * Minimal step navigation — text tabs with an underline active state (no step numbers, no bar graphs).
 */
export function DnaStepTabNav({
  steps,
  activeKey,
  onStepChange,
  className,
}: {
  steps: DnaStepTab[];
  activeKey: string;
  onStepChange: (key: string) => void;
  className?: string;
}) {
  return (
    <nav
      className={cn('-mx-1 flex w-full gap-0.5 overflow-x-auto pb-px', className)}
      aria-label="Company Information sections"
    >
      {steps.map((s) => {
        const active = s.key === activeKey;
        return (
          <button
            key={s.key}
            type="button"
            onClick={() => onStepChange(s.key)}
            className={cn(
              'relative shrink-0 whitespace-nowrap rounded-lg px-3 py-2.5 text-sn-sm font-medium transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              active
                ? 'text-foreground'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
          >
            {active ? (
              <span
                className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground/90"
                aria-hidden
              />
            ) : null}
            <span className="relative">{s.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
