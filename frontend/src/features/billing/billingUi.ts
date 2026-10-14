import { cn } from '@/lib/utils';

/** Slightly rounder controls on billing (buttons, selects). */
export const BILLING_CONTROL_ROUND = 'rounded-xl';

/** Flat section cards — Cursor-style billing surfaces (no heavy elevation). */
export const BILLING_LIST_PANEL_CLASS = cn(
  BILLING_CONTROL_ROUND,
  'overflow-hidden border border-[color:var(--line2)] bg-[color:var(--s1)]',
);

/** Section title row above tables; spacing unchanged, minimal chrome. */
export const BILLING_PANEL_HEADER_BAND_CLASS =
  'border-b border-[color:var(--line2)] px-5 py-4 sm:px-6';

/** Muted column labels for usage / invoice tables. */
export const BILLING_TABLE_HEAD_CLASS =
  'text-sn-sm font-normal normal-case tracking-normal text-[color:var(--t2)]';

/** Primary text button on billing cards (Adjust plan, Manage in Stripe). */
export const BILLING_CARD_ACTION_CLASS = cn(
  BILLING_CONTROL_ROUND,
  'shrink-0 border-[color:var(--line2)] bg-[color:var(--s2)]/50 text-[color:var(--t1)] hover:bg-[color:var(--s2)]',
);

export const BILLING_SELECT_TRIGGER_CLASS = cn(
  BILLING_CONTROL_ROUND,
  'border-[color:var(--line2)] bg-[color:var(--s2)]/40',
);

/** Annual savings strip — brand blue, readable in light and dark. */
export const BILLING_UPGRADE_STRIP_CLASS = cn(
  'border border-[color:color-mix(in_oklab,var(--blue)_32%,var(--line2))]',
  'bg-[color:color-mix(in_oklab,var(--blue)_7%,var(--s1))]',
  'shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]',
  'dark:border-[color:var(--bb)] dark:bg-[color:var(--bt)]',
);

export const BILLING_UPGRADE_STRIP_TEXT_CLASS =
  'font-medium text-[#1d4ed8] dark:text-[color:color-mix(in_oklab,var(--blue)_88%,white)]';

export const BILLING_UPGRADE_CTA_CLASS = cn(
  'inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors',
  'border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))]',
  'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))] text-[#1d4ed8]',
  'hover:bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s1))]',
  'dark:border-[color:var(--bb)] dark:bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s2))]',
  'dark:text-[color:var(--blue)] dark:hover:bg-[color:color-mix(in_oklab,var(--blue)_24%,var(--s2))]',
);
