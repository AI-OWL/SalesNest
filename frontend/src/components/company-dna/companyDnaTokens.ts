/** Matches the “Workspace” eyebrow on Company DNA — reuse for section labels. */
export const DNA_LABEL_UPPER =
  'text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--t2)]'

/**
 * Secondary copy on KPI and onboarding cards: mixes `--t1` into `--t2` so text stays
 * below heading emphasis but reads clearly on `var(--s2)` / `var(--s3)`.
 */
export const DNA_CARD_MUTED =
  'text-[color:color-mix(in_oklab,var(--t1)_52%,var(--t2))]'
