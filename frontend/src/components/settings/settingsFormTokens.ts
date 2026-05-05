import { cn } from '@/lib/utils'

/** Borderless, filled controls for Settings — subtle focus ring instead of light borders. */
export const SETTINGS_INPUT_CLASS = cn(
  'h-10 w-full min-w-0 rounded-xl border-0 bg-[color:var(--s3)] px-3 py-2 text-sm text-[color:var(--t1)] shadow-none outline-none transition-colors',
  'placeholder:text-[color:var(--t3)] ring-0 focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-[color:var(--bb)] focus-visible:ring-offset-0',
  'dark:bg-[color:var(--s3)] dark:disabled:bg-[color:var(--s4)] disabled:opacity-50 disabled:cursor-not-allowed',
)

export const SETTINGS_SELECT_TRIGGER = cn(
  'flex h-10 min-h-10 w-full min-w-0 items-center justify-between gap-2 rounded-xl border-0 bg-[color:var(--s3)] px-3 py-2 text-sm text-[color:var(--t1)] shadow-none outline-none transition-colors',
  'ring-0 focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-[color:var(--bb)] focus-visible:ring-offset-0',
  'hover:bg-[color:var(--s4)] data-placeholder:text-[color:var(--t3)] disabled:opacity-50',
  'dark:bg-[color:var(--s3)] dark:hover:bg-[color:var(--s4)] data-[size=default]:h-10 data-[size=sm]:h-9',
  '[&_svg]:text-[color:var(--t2)] *:data-[slot=select-value]:line-clamp-1',
)
