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
      className={cn(
        'inline-flex overflow-hidden rounded-xl border border-border/70 bg-muted/20 shadow-sm dark:border-white/10 dark:bg-black/20',
        className,
      )}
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
              'focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--sn-red)]/35',
              i > 0 && 'border-l border-border/60 dark:border-white/10',
              selected
                ? 'bg-[var(--sn-red)] text-white hover:bg-[var(--sn-red-hover)]'
                : 'bg-transparent text-foreground hover:bg-muted/50 dark:hover:bg-white/[0.06]',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
