import { cn } from '@/lib/utils'

/** Shared leaderboard profile / peer modal surface — readable in light and dark. */
export const LB_PROFILE_DIALOG = cn(
  'max-h-[min(92vh,920px)] w-[min(92vw,820px)] max-w-none gap-0 overflow-y-auto p-0 ring-0',
  'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
  'shadow-[0_16px_48px_rgba(15,23,40,0.14),0_2px_8px_rgba(15,23,40,0.06)]',
  'dark:border-[color:var(--line2)] dark:bg-[color:var(--s2)]',
  'dark:shadow-[0_24px_64px_rgba(0,0,0,0.55)]',
)

export const LB_PROFILE_HEADER = cn(
  'space-y-1 border-b border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-4 text-left',
  'dark:bg-[color:var(--s2)]',
)

export const LB_PROFILE_TITLE = cn(
  'flex items-center gap-2 text-[17px] font-semibold tracking-tight text-[color:var(--t1)]',
)

export const LB_PROFILE_DESC = cn('text-[13px] text-[color:var(--t3)]')

export const LB_PROFILE_BODY = cn('space-y-4 px-6 py-5')

export const LB_PROFILE_PANEL = cn(
  'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4',
  'dark:bg-[color:var(--s3)]/55',
)

export const LB_PROFILE_PANEL_POSITIVE = cn(
  LB_PROFILE_PANEL,
  'border-emerald-600/25 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-950/25',
)

export const LB_PROFILE_PANEL_WARN = cn(
  LB_PROFILE_PANEL,
  'border-amber-600/25 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-950/20',
)

export const LB_PROFILE_ACCENT_POSITIVE = cn(
  'text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-800 dark:text-emerald-300/90',
)

export const LB_PROFILE_ACCENT_WARN = cn(
  'text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-900 dark:text-amber-200/90',
)

export const LB_PROFILE_STAT = cn(
  'min-w-0 overflow-hidden rounded-lg border border-[color:var(--line2)] bg-[color:var(--bg)] px-3 py-2.5',
  'dark:bg-[color:var(--s1)]',
)

export const LB_PROFILE_STAT_LABEL = cn(
  'text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]',
)

export const LB_PROFILE_STAT_VALUE = cn(
  'mt-0.5 text-[15px] font-bold tabular-nums text-[color:var(--t1)]',
)

export const LB_PROFILE_SECTION_LABEL = cn(
  'text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]',
)

export const LB_PROFILE_MUTED = cn('text-[13px] text-[color:var(--t2)]')
