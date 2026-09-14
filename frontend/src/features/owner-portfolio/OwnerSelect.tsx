'use client';

import type { ReactNode } from 'react';
import AnimatedDropdown from '@/components/ui/animated-dropdown';
import { cn } from '@/lib/utils';

export type OwnerSelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

/**
 * Owner-page select — AnimatedDropdown (emerald-ui motion) + optional search.
 * Prefer this over native `<select>` / Radix Select on owner surfaces.
 */
export function OwnerSelect({
  value,
  onValueChange,
  options,
  placeholder = 'Select…',
  ariaLabel,
  className,
  size = 'md',
  leading,
  searchPlaceholder,
  disabled = false,
  disablePortal = false,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: OwnerSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  size?: 'sm' | 'md';
  leading?: ReactNode;
  /** Override search; defaults on when options.length > 6. Pass false to hide. */
  searchPlaceholder?: string | false;
  disabled?: boolean;
  disablePortal?: boolean;
}) {
  const showSearch =
    searchPlaceholder === false
      ? undefined
      : searchPlaceholder || (options.length > 6 ? 'Search…' : undefined);

  return (
    <div
      className={cn('inline-flex min-w-0 items-center gap-2', className)}
      aria-label={ariaLabel}
    >
      {leading ? <span className="shrink-0 text-[color:var(--t2)]">{leading}</span> : null}
      <AnimatedDropdown
        className={cn(
          'min-w-0 flex-1',
          size === 'sm' && '[&_button]:h-9 [&_button]:text-[12.5px]',
        )}
        options={options.map((o) => ({
          id: o.value,
          label: o.label,
          disabled: o.disabled,
        }))}
        value={value}
        onChange={onValueChange}
        placeholder={placeholder}
        searchPlaceholder={showSearch}
        disabled={disabled}
        disablePortal={disablePortal}
        variant="boxed"
        showTriggerSublabel={false}
      />
    </div>
  );
}
