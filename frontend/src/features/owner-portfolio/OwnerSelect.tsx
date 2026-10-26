'use client';

import type { ReactNode } from 'react';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import { cn } from '@/lib/utils';

export type OwnerSelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
  /** Shown in the list and optionally on the trigger. */
  description?: string;
};

/**
 * Owner-page combobox. Searchable when there are many options.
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
  /** Kept for API compatibility; combobox uses popover modal=false in dialogs. */
  disablePortal?: boolean;
}) {
  const showSearch =
    searchPlaceholder === false
      ? undefined
      : searchPlaceholder || (options.length > 6 ? 'Search…' : undefined);

  const comboboxOptions: ComboboxOption[] = options.map((o) => ({
    value: o.value,
    label: o.label,
    description: o.description,
    disabled: o.disabled,
  }));

  return (
    <div
      className={cn('inline-flex min-w-0 items-center gap-2', className)}
      aria-label={ariaLabel}
    >
      {leading ? <span className="shrink-0 text-[color:var(--t2)]">{leading}</span> : null}
      <Combobox
        className="min-w-0 flex-1"
        triggerClassName={size === 'sm' ? 'h-9 min-h-9 py-1.5 text-sn-sm' : undefined}
        value={value}
        onValueChange={onValueChange}
        options={comboboxOptions}
        placeholder={placeholder}
        searchPlaceholder={showSearch}
        disabled={disabled}
        ariaLabel={ariaLabel}
        modal={!disablePortal}
      />
    </div>
  );
}
