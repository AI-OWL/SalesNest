import { cn } from '@/lib/utils'

/** Panel surface shared across settings sections. */
export const SETTINGS_PANEL = cn(
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]',
)

export const SETTINGS_FIELD_LABEL = 'block text-[12px] font-medium text-[color:var(--t2)]'

export const SETTINGS_PRIMARY_BUTTON = cn(
  'rounded-xl bg-[color:var(--blue)] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-50',
)

/** Filled controls for Settings , matches workspace / analytics form rhythm. */
export const SETTINGS_INPUT_CLASS = cn(
  'h-10 w-full min-w-0 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[13px] text-[color:var(--t1)] shadow-none outline-none transition-colors',
  'placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)] focus-visible:ring-offset-0',
  'disabled:cursor-not-allowed disabled:opacity-50',
)

export const SETTINGS_SELECT_TRIGGER = cn(
  'flex h-10 min-h-10 w-full min-w-0 items-center justify-between gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[13px] text-[color:var(--t1)] shadow-none outline-none transition-colors',
  'focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)] focus-visible:ring-offset-0',
  'hover:bg-[color:var(--s4)] data-placeholder:text-[color:var(--t3)] disabled:opacity-50',
  'data-[size=default]:h-10 data-[size=sm]:h-9',
  '[&_svg]:text-[color:var(--t2)] *:data-[slot=select-value]:line-clamp-1',
)

export const SETTINGS_SELECT_CONTENT = cn(
  'z-[80] w-[var(--radix-select-trigger-width)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1.5 text-[color:var(--t1)] shadow-xl shadow-black/30',
)

export const SETTINGS_SELECT_ITEM = cn(
  'cursor-pointer rounded-[8px] px-3 py-2.5 text-[13px] font-medium text-[color:var(--t1)] transition-[background-color,color] duration-100 ease-out',
  'hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]',
  'focus:bg-[color:var(--s4)] focus:text-[color:var(--t1)]',
  'data-[highlighted]:bg-[color:var(--s4)] data-[highlighted]:text-[color:var(--t1)]',
  'data-[state=checked]:bg-[color:var(--bt)] data-[state=checked]:text-[color:var(--blue)]',
)
