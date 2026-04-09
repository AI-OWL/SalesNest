'use client';

import { cn } from '@/lib/utils';

export type SegmentedValue = string;

export function SegmentedControl<T extends SegmentedValue>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  className?: string;
}) {
  return (
    <div
      className={cn('inline-flex overflow-hidden rounded-lg border border-border bg-card shadow-sm', className)}
      role="tablist"
    >
      {options.map((opt, i) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(opt.value)}
            className={cn(
              'px-4 py-2 text-[13px] font-semibold transition-colors sm:px-5',
              'focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              i > 0 && 'border-l border-border',
              selected
                ? 'bg-primary text-primary-foreground'
                : 'bg-transparent text-foreground hover:bg-muted/80 dark:hover:bg-muted/50',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
