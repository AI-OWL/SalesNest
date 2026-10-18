'use client';

import { useMemo, useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export type ComboboxOption = {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
};

export type ComboboxProps = {
  value: string;
  onValueChange: (value: string) => void;
  options: ComboboxOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  ariaLabel?: string;
  /** Use inside dialogs so focus stays predictable. */
  modal?: boolean;
};

const OWNER_TRIGGER_CLASS = cn(
  'h-10 w-full justify-between gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2',
  'text-left font-semibold text-[color:var(--t1)] shadow-none',
  'hover:border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] hover:bg-[color:var(--s3)]',
  'dark:border-[color:rgba(255,255,255,0.14)] dark:bg-[color:var(--s3)] dark:hover:bg-[color:var(--s4)]',
  'data-[state=open]:border-[color:var(--blue)]/50',
);

export function Combobox({
  value,
  onValueChange,
  options,
  placeholder = 'Select…',
  searchPlaceholder,
  emptyMessage = 'No results found.',
  disabled = false,
  className,
  triggerClassName,
  ariaLabel,
  modal = true,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);

  const selected = useMemo(
    () => options.find((o) => o.value === value),
    [options, value],
  );

  const showSearch = Boolean(searchPlaceholder);

  return (
    <Popover open={open} onOpenChange={setOpen} modal={modal}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          disabled={disabled}
          className={cn(OWNER_TRIGGER_CLASS, triggerClassName, className)}
        >
          <span className="min-w-0 flex-1 truncate text-left text-sn-sm font-semibold leading-tight">
            {selected?.label ?? placeholder}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={cn(
          'w-[var(--radix-popover-trigger-width)] min-w-[12rem] p-0',
          'border-[color:var(--line2)] bg-[color:var(--s1)] dark:bg-[color:var(--s2)]',
        )}
      >
        <Command
          className="bg-transparent"
          filter={(value, search) => {
            if (!search.trim()) return 1;
            return value.toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0;
          }}
        >
          {showSearch ? (
            <CommandInput placeholder={searchPlaceholder} className="h-9 border-[color:var(--line2)]" />
          ) : null}
          <CommandList>
            <CommandEmpty className="py-4 text-sn-sm text-[color:var(--t3)]">{emptyMessage}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => {
                const keywords = [option.label, option.description].filter(Boolean).join(' ');
                const active = option.value === value;
                return (
                  <CommandItem
                    key={option.value}
                    value={keywords}
                    disabled={option.disabled}
                    onSelect={() => {
                      onValueChange(option.value);
                      setOpen(false);
                    }}
                    className={cn(
                      'cursor-pointer rounded-md py-2',
                      active &&
                        'bg-[color:var(--bt)] aria-selected:bg-[color:var(--bt)] dark:bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s3))]',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate text-sn-sm">{option.label}</span>
                    <Check
                      className={cn('ml-2 size-4 shrink-0', active ? 'opacity-100' : 'opacity-0')}
                      aria-hidden
                    />
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
