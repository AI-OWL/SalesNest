'use client';

import { cn } from '@/lib/utils';

export type RangeSegmentOption = {
  key: string;
  value: number;
  label: string;
};

type RangeSegmentedControlProps = {
  value: number;
  options: readonly RangeSegmentOption[];
  onChange: (value: number) => void;
  ariaLabel?: string;
  className?: string;
};

export function RangeSegmentedControl({
  value,
  options,
  onChange,
  ariaLabel = 'Select range',
  className,
}: RangeSegmentedControlProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center gap-1 rounded-[18px] border border-[color:color-mix(in_oklab,var(--line)_72%,transparent)] bg-[color:color-mix(in_oklab,var(--s1)_90%,black_10%)] p-1.5 shadow-[inset_0_1px_0_color-mix(in_oklab,var(--line)_24%,transparent)]',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.key}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            className={cn(
              'min-w-[82px] rounded-[12px] px-4 py-2.5 text-[13px] font-semibold leading-none tracking-[-0.02em] transition-colors duration-150',
              active
                ? 'bg-[color:color-mix(in_oklab,var(--blue)_30%,var(--s1)_70%)] text-[color:var(--blue)]'
                : 'text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
