'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ProfileWideOption = { id: string; label: string };

type ProfileStepWideOptionsProps = {
  options: ProfileWideOption[];
  valueId: string | null;
  onSelect: (id: string) => void;
  /** When false, options stay visually neutral until user picks (no pre-highlight). */
  disabled?: boolean;
  className?: string;
};

/**
 * Full-width selectable rows (quiz-style) for onboarding — no “correct” answer,
 * just clear tap targets and focus rings for dark surfaces.
 */
export function ProfileStepWideOptions({
  options,
  valueId,
  onSelect,
  disabled = false,
  className,
}: ProfileStepWideOptionsProps) {
  return (
    <div className={cn('flex flex-col gap-2.5', className)} role="listbox" aria-label="Choices">
      {options.map((o) => {
        const selected = valueId === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="option"
            aria-selected={selected}
            disabled={disabled}
            onClick={() => onSelect(o.id)}
            className={cn(
              'flex w-full items-center justify-between gap-3 rounded-xl border-2 px-4 py-3.5 text-left text-sn-base font-medium leading-snug tracking-[-0.02em] text-[color:var(--t1)] transition-all duration-200',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_35%,transparent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]',
              selected
                ? 'border-[color:color-mix(in_oklab,var(--onb-blue)_55%,var(--line2)_45%)] bg-[color:var(--s4)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                : 'border-[color:var(--line2)] bg-[color:var(--s3)]/80 hover:border-[color:color-mix(in_oklab,var(--t3)_20%,var(--line2)_80%)] hover:bg-[color:var(--s4)]/60',
              disabled && 'pointer-events-none opacity-50',
            )}
          >
            <span className="min-w-0 flex-1">{o.label}</span>
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors',
                selected
                  ? 'border-[color:color-mix(in_oklab,var(--onb-blue)_50%,var(--line2)_50%)] bg-[color:color-mix(in_oklab,var(--onb-blue)_22%,var(--s2))] text-[color:var(--t1)]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s2)]/50 text-[color:var(--t3)]',
              )}
              aria-hidden
            >
              <Check className={cn('h-4 w-4', selected ? 'opacity-100' : 'opacity-0')} strokeWidth={2.5} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
