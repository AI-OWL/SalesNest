import { cn } from '@/lib/utils';

/** Hatch admin chrome — ties to `--hatch-admin-sidebar` in globals.css (dark: nav rail / `--bg-surface` family, not `--card`). */
export const HATCH_ADMIN_SIDEBAR_BG = 'hsl(var(--hatch-admin-sidebar))';

/** Lead Library / Sessions-style surface: elevated card on the app canvas. */
export const HATCH_ELEVATED_CARD_CLASS =
  'rounded-2xl border border-border bg-card text-foreground shadow-sm';

/**
 * Page-level ambient — same family as CRM integrations (`sn-aurora-hero` in globals.css):
 * soft violet + brand red radial wash behind content.
 */
export const HATCH_PAGE_AMBIENT_LAYER_CLASS =
  'pointer-events-none absolute inset-x-0 top-0 h-[min(420px,48vh)] sn-aurora-hero opacity-[0.26] dark:opacity-[0.36]';

/**
 * Lead Library–style vertical wash (primary → fuchsia) layered under Hatch chrome content.
 * Pairs with {@link HATCH_PAGE_AMBIENT_LAYER_CLASS} for extra depth in light and dark mode.
 */
export const HATCH_LEAD_STYLE_HERO_GRADIENT_CLASS =
  'pointer-events-none absolute inset-x-0 top-0 z-[1] h-[min(380px,52vh)] bg-gradient-to-b from-primary/16 via-fuchsia-500/10 to-transparent dark:from-primary/12 dark:via-fuchsia-500/14 dark:to-transparent';

/**
 * Compact Hatch tiles — solid card surface (standard `bg-card`, no gradient glass).
 * Add padding in the caller (`p-4`, `p-5`, etc.).
 */
export const HATCH_BENTO_TILE_CLASS =
  'rounded-2xl border border-border bg-card text-foreground shadow-sm';

/**
 * Command center — **flat** tiles (no glass gradient, no inset glow).
 * Use for Sessions KPIs, flat lists, and surfaces that should match owner “solid slab” chrome.
 * Borders use `--line` / `--line2` from tokens — never raw `white/8`, which reads as harsh rims on dark UI.
 */
export const HATCH_COMMAND_SOLID_TILE_CLASS = cn(
  'rounded-2xl border border-[color:var(--line2)] bg-card text-foreground shadow-sm',
  'dark:border-[color:var(--line)] dark:bg-[color:var(--s3)]/55 dark:shadow-none',
);

/**
 * Inset tiles — **no border**; slightly lifted surface for grids nested inside {@link HATCH_COMMAND_FLAT_PANEL_CLASS}
 * (avoids double frames / “nested white boxes” in dark mode).
 */
export const HATCH_COMMAND_INSET_TILE_CLASS = cn(
  'rounded-2xl bg-[color:var(--s3)]/40 text-foreground',
  'dark:bg-[color:var(--s3)]/35',
);

/**
 * Flat shell for large panels (e.g. sessions table) — `bg-card`, no gradient wash (uses `--card` in dark).
 */
/** Flat panels — single soft edge via `--line` (softer than `--line2` on outer shells). */
export const HATCH_COMMAND_FLAT_PANEL_CLASS = cn(
  'rounded-2xl border border-[color:var(--line)] bg-card text-foreground shadow-sm',
  'dark:border-[color:var(--line)] dark:bg-[color:var(--s2)] dark:shadow-none',
);

/**
 * Large Hatch panels — same solid card treatment as the rest of the admin UI.
 */
export const HATCH_DEEP_PANEL_CLASS = cn(
  'relative overflow-hidden rounded-2xl border border-border/90 text-foreground shadow-md ring-1 ring-black/[0.04]',
  'bg-gradient-to-b from-card to-[hsl(220_14%_95%)]',
  'transition-[box-shadow,border-color] hover:shadow-lg',
  'dark:border-white/[0.08] dark:bg-card dark:shadow-[0_22px_56px_-32px_rgba(0,0,0,0.75)] dark:ring-0',
  'dark:[background-image:none] dark:hover:border-white/[0.1]',
);

/**
 * Course hub section shelf — slightly **deeper** than {@link HATCH_BENTO_TILE_CLASS} / `bg-card` tiles
 * (matches Hatch dashboard: dark canvas under lighter stat cards). Light: calm paper-like slab;
 * dark: deep slate for contrast with inner cards.
 */
export const HATCH_COURSE_HUB_SHELF_CLASS = cn(
  'relative overflow-hidden rounded-2xl border text-foreground',
  'border-border/85 bg-gradient-to-b from-card via-[hsl(220_16%_96%)] to-[hsl(220_12%_92%)] shadow-md ring-1 ring-black/[0.04]',
  'dark:ring-white/[0.04]',
  'dark:border-white/[0.07]',
  'dark:bg-gradient-to-b dark:from-[hsl(224_36%_12%)] dark:via-[hsl(224_35%_11%)] dark:to-[hsl(226_38%_9.5%)]',
  'dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.035)]',
);

/**
 * Training Hub “program” shell — same as {@link TrainingHubBrowse} industry section:
 * `sn-panel-dark` navy charcoal (not flat black), subtle border + depth.
 */
export const HATCH_TRAINING_PROGRAM_SHELL_CLASS = cn(
  'sn-panel-dark relative overflow-hidden rounded-2xl border border-border text-foreground',
  'shadow-[0_24px_80px_-32px_rgba(0,0,0,0.35)] dark:border-white/10 dark:shadow-[0_24px_80px_-32px_rgba(0,0,0,0.55)]',
);

/** Inner tiles on top of {@link HATCH_TRAINING_PROGRAM_SHELL_CLASS} — raised “briefing card” on the navy shell. */
export const HATCH_TRAINING_PROGRAM_INNER_CARD_CLASS = cn(
  'rounded-2xl border text-foreground',
  'border-zinc-200/80 bg-gradient-to-b from-card to-zinc-50/70 shadow-sm',
  'dark:border-white/[0.09] dark:from-[hsl(224_28%_16%)] dark:to-[hsl(224_32%_12%)]',
  'dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.055),0_10px_36px_-18px_rgba(0,0,0,0.55)]',
);

/** Nested inset blocks inside Hatch panels — soft edge, no “chalky” rim in dark mode. */
export const HATCH_NESTED_INSET_TILE_CLASS = cn(
  'rounded-xl border border-border/85 bg-gradient-to-b from-[hsl(220_14%_94%)] to-[hsl(220_10%_90%)] text-foreground shadow-sm ring-1 ring-inset ring-black/[0.035]',
  'dark:border-white/[0.06] dark:bg-white/[0.035] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045)] dark:ring-0',
  'dark:[background-image:none]',
);

/** Owner workspace / library: default card slab `--s3` (#2a2a2f). */
export const WORKSPACE_CARD_CLASS = cn(
  'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)] shadow-sm',
);

/**
 * Elevated shell for Hatch Learn list UIs (practice history table, leaderboard table block).
 * Matches rep workspace card depth.
 */
export const HATCH_LEARN_LIST_PANEL_CLASS = cn(
  WORKSPACE_CARD_CLASS,
  'rounded-2xl overflow-hidden',
  'shadow-[0_18px_42px_-28px_rgba(0,0,0,0.5)] dark:shadow-[0_18px_42px_-28px_rgba(0,0,0,0.72)]',
);

/** Shared table header band — practice history column header + leaderboard `<thead>`. */
export const HATCH_LEARN_TABLE_HEADER_BAND_CLASS = cn(
  'border-b-2 border-[color:var(--line2)] bg-[color:var(--s2)]/50',
);

/** Cell padding for header and body rows (learn tables). */
export const HATCH_LEARN_TABLE_CELL_PAD_CLASS = 'px-5 py-3';

/** Shared Branches / owner / team table body — grey, not bright white. */
export const TABLE_BODY_TEXT_CLASS =
  'text-[color:color-mix(in_oklab,var(--t1)_36%,var(--t2)_64%)]';

export const HATCH_LEARN_TABLE_HEAD_TEXT_CLASS =
  'text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]';

export const HATCH_LEARN_TABLE_THEAD_STICKY_CLASS = cn(
  'sticky top-0 z-10',
  HATCH_LEARN_TABLE_HEADER_BAND_CLASS,
);

/**
 * Body row surface: zebra striping + clear divider. Use `emphasis` for “you” / selected cohort row.
 * `placeholder` = empty padded rows (history fixed-height pages).
 */
export function hatchLearnTableBodyRowClass(
  rowIndex: number,
  opts?: { emphasis?: boolean; placeholder?: boolean },
) {
  const { emphasis, placeholder } = opts ?? {};
  if (placeholder) {
    return cn(
      'border-b border-[color:var(--line2)]',
      rowIndex % 2 === 0 ? 'bg-[color:var(--s1)]/15' : 'bg-[color:var(--s2)]/22',
    );
  }
  if (emphasis) {
    return cn(
      'border-b border-[color:var(--line2)] transition-colors',
      'bg-[color:var(--blue)]/14 hover:bg-[color:var(--blue)]/20',
    );
  }
  return cn(
    'border-b border-[color:var(--line2)] transition-colors',
    rowIndex % 2 === 0
      ? 'bg-[color:var(--s1)]/22 hover:bg-[color:var(--s2)]/45'
      : 'bg-[color:var(--s2)]/28 hover:bg-[color:var(--s2)]/50',
  );
}

/** Icon tile — matches PathCards / command center shortcuts. */
export const WORKSPACE_ICON_WELL_CLASS = cn(
  'inline-flex shrink-0 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] text-[color:var(--blue)]',
);

/**
 * WorkspaceKpiStatisticCard icon wells — light: saturated icon on tinted bg;
 * dark: soft pastels on `--s3` tiles.
 */
export const WORKSPACE_KPI_ICON_SHELL = {
  sky: cn('bg-sky-500/10 ring-sky-500/25', 'text-sky-600 dark:text-sky-400'),
  violet: cn('bg-violet-500/10 ring-violet-500/25', 'text-violet-600 dark:text-violet-300'),
  orange: cn('bg-orange-500/10 ring-orange-400/30', 'text-orange-600 dark:text-orange-300'),
  yellow: cn('bg-yellow-500/10 ring-yellow-400/35', 'text-amber-600 dark:text-yellow-200'),
  emerald: cn('bg-emerald-500/10 ring-emerald-500/25', 'text-emerald-600 dark:text-emerald-400'),
  amber: cn('bg-amber-500/10 ring-amber-500/25', 'text-amber-600 dark:text-amber-400'),
  blue: cn(
    'bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] ring-[color:color-mix(in_oklab,var(--blue)_30%,transparent)]',
    'text-[color:var(--blue)]',
  ),
  neutral: cn(
    'bg-[color:var(--s4)] ring-[color:var(--line)] text-[color:var(--t2)]',
    'dark:bg-white/[0.06] dark:ring-[color:var(--line2)]',
  ),
} as const;

/**
 * Rep dashboard KPI icon wells — same palette as workspace KPIs with `ring-1 ring-inset`
 * so icons stay saturated and readable in light mode.
 */
/** Error / request-timeout alerts on tinted red surfaces (Hatch learn, training hub). */
export const HATCH_ERROR_ALERT_BANNER_CLASS = cn(
  'rounded-lg border border-red-500/30 bg-red-500/8 px-4 py-3 text-[13px] leading-snug',
  'text-red-800 dark:text-red-200',
);

/** Amber warning strips (session notices, eligibility gates). */
export const HATCH_WARN_ALERT_BANNER_CLASS = cn(
  'border border-amber-500/35 bg-amber-500/10',
  'text-amber-900 dark:text-amber-100',
);

export const REP_KPI_ICON_SHELL = {
  sky: cn('ring-1 ring-inset', WORKSPACE_KPI_ICON_SHELL.sky),
  violet: cn('ring-1 ring-inset', WORKSPACE_KPI_ICON_SHELL.violet),
  orange: cn('ring-1 ring-inset', WORKSPACE_KPI_ICON_SHELL.orange),
  yellow: cn('ring-1 ring-inset', WORKSPACE_KPI_ICON_SHELL.yellow),
  emerald: cn('ring-1 ring-inset', WORKSPACE_KPI_ICON_SHELL.emerald),
  amber: cn('ring-1 ring-inset', WORKSPACE_KPI_ICON_SHELL.amber),
  blue: cn('ring-1 ring-inset', WORKSPACE_KPI_ICON_SHELL.blue),
  neutral: cn('ring-1 ring-inset', WORKSPACE_KPI_ICON_SHELL.neutral),
  red: cn('ring-1 ring-inset bg-red-500/10 ring-red-500/25', 'text-red-600 dark:text-red-300'),
} as const;

/**
 * Hatch owner command center — KPI tiles.
 * Light: soft paper gradient; **dark: `--s3`** slab (same as workspace metric cards).
 * Optional left accent: `border-l-2 border-l-emerald-400/50` from the caller.
 */
export const HATCH_COMMAND_KPI_TILE_CLASS = cn(
  'relative overflow-hidden rounded-2xl border p-5 transition-[box-shadow,border-color] duration-200',
  'border-border/90 bg-gradient-to-br from-card via-[hsl(220_18%_97%)] to-[hsl(220_14%_93%)] shadow-sm ring-1 ring-black/[0.045]',
  'hover:border-border hover:shadow-md',
  'dark:border-[color:var(--line2)] dark:bg-[color:var(--s3)] dark:bg-none dark:shadow-sm dark:ring-0',
  'dark:hover:border-[color:var(--bb)] dark:hover:shadow-md',
);

/**
 * Nested tiles (Create course wizard / DNA) — **slightly** below `bg-card` shell, not KPI-level depth.
 */
export const HATCH_COMMAND_DEEP_TILE_CLASS = cn(
  'relative overflow-hidden rounded-xl border p-5 shadow-sm',
  'border-border/90 bg-gradient-to-b from-[hsl(220_16%_95%)] to-[hsl(220_12%_91%)] ring-1 ring-black/[0.04]',
  'dark:border-[color:var(--line)] dark:bg-[color:var(--s2)] dark:bg-none dark:shadow-none dark:ring-0 dark:[background-image:none]',
);

/** Large panels: charts, live pulse — flat `bg-card` (command center, light + dark). */
export const HATCH_COMMAND_PANEL_CLASS = cn(
  'rounded-2xl border border-border/90 bg-card p-6 text-foreground shadow-md ring-1 ring-black/[0.04]',
  'dark:border-white/[0.08] dark:shadow-sm dark:ring-0',
);

/**
 * Flat, slightly lifted surface — lighter than {@link HATCH_COMMAND_PANEL_CLASS} (no gradient).
 * Use for velocity / live pulse / radar / matrix on the Hatch owner canvas.
 * Background matches the primary nav sidebar (`bg-card` / `--card`).
 */
export const HATCH_COMMAND_LIGHT_PANEL_CLASS = cn(
  'rounded-2xl border p-6',
  /* Light: subtle depth vs canvas; dark: `--s2` shelf — token border only (no white hairline rings). */
  'border-border/90 bg-gradient-to-b from-card to-[hsl(220_14%_95%)] shadow-md ring-1 ring-black/[0.04]',
  'dark:border-[color:var(--line2)] dark:bg-[color:var(--s2)] dark:shadow-none dark:ring-0 dark:[background-image:none]',
);

/** Nested chart wells — **slightly** inset vs `bg-card` (radar, analytics, cohort charts). */
export const HATCH_COMMAND_CHART_WELL_CLASS = cn(
  'rounded-xl border p-4 sm:p-5',
  'border-border/85 bg-gradient-to-b from-[hsl(220_16%_94%)] to-[hsl(220_12%_90%)] shadow-sm ring-1 ring-inset ring-black/[0.04]',
  'dark:border-[color:var(--line2)] dark:bg-[color:var(--s3)] dark:shadow-none dark:ring-0 dark:[background-image:none]',
);

/** AI coach / assistant strips — violet wash + subtle ring (reads as “smart layer”, not a form box). */
export const HATCH_AI_COACH_SURFACE_CLASS = cn(
  'rounded-xl border-0 bg-gradient-to-br from-violet-500/[0.08] via-muted/30 to-[var(--sn-red)]/[0.06]',
  'text-foreground/95 shadow-sm ring-1 ring-inset ring-white/10',
  'dark:from-violet-500/12 dark:via-white/[0.03] dark:to-[var(--sn-red)]/10 dark:ring-white/[0.07]',
);

/**
 * Primary CTA on Training Hub coach (“Jump to scenarios”) — violet → fuchsia pill.
 * Reuse for Hatch flows that should match that surface (e.g. company research brief actions).
 */
export const TRAINING_HUB_SCENARIO_CTA_CLASSNAME =
  'inline-flex items-center justify-center gap-2 rounded-full border-0 bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-900/40 transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-background';

/** Hatch dashboard metric tiles — same `--s3` slab as workspace. */
export const HATCH_STAT_CARD_CLASSNAME = cn(WORKSPACE_CARD_CLASS, 'p-5');

/**
 * Command Center / Integrations / Sessions — KPI metric tiles (`--s3`).
 */
export const HATCH_METRIC_KPI_TILE_CLASS = cn(
  WORKSPACE_CARD_CLASS,
  'rounded-[var(--r-lg)] p-5 shadow-sm transition-colors duration-200 hover:border-[color:var(--bb)]',
);

/**
 * Large panel ambient — soft brand red + violet (secondary).
 */
export const HATCH_HUB_AMBIENT_STYLE = {
  background:
    'radial-gradient(ellipse 62% 70% at 0% 0%, rgba(45,212,191,0.14), transparent 54%), radial-gradient(ellipse 52% 60% at 100% 100%, rgba(167,139,250,0.18), transparent 52%)',
} as const;

/**
 * Main Hatch admin content column — uses `--app-canvas` tokens (globals.css).
 * tailwind-merge drops conflicting `bg-background` from SnHatchPageCanvas when this is passed.
 */
export const HATCH_ADMIN_CANVAS_CLASS = 'bg-[var(--bg)] font-sans text-[color:var(--t1)]';

/**
 * Card surfaces — align with Sessions / `app-surface-card` (see globals.css).
 * Slight lift in light mode; restrained shadow in dark mode.
 */
export function hatchElevatedCard(className?: string) {
  return cn('rounded-2xl border border-border bg-card text-foreground shadow-elevated', className);
}

export function hatchCalmCard(className?: string) {
  return cn('rounded-2xl border border-border bg-card text-foreground shadow-sm', className);
}

export function hatchSolidPanel(className?: string) {
  return cn('rounded-2xl border border-border bg-card text-foreground shadow-sm', className);
}

/** Large setup / wizard panels — restrained shadow (pairs with `.hatch-setup-shell` in globals.css). */
export function hatchSectionSurface(className?: string) {
  return cn('rounded-2xl border border-border bg-card text-foreground shadow-sm', className);
}
