import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

/**
 * Visual baseline for the onboarding path (welcome + team blocks).
 * Parent sets `style` from `useOnboardingShellTheme()` (or static dark vars) so children can use `var(--bg)`, `var(--s1)`, etc.
 */
export const onboardingBlockThemeVarsDark = {
  '--bg': '#000000',
  '--s1': '#1a1a1a',
  '--s2': '#161616',
  '--s3': '#111111',
  '--s4': '#27272a',
  '--line': 'rgba(255, 255, 255, 0.06)',
  '--line2': 'rgba(255, 255, 255, 0.1)',
  '--t1': '#ffffff',
  '--t2': '#c4c9d1',
  '--t3': '#9ca3af',
  '--onb-blue': '#3b82f6',
  '--onb-blue-soft': 'rgba(59, 130, 246, 0.14)',
  '--onb-primary-cta': '#2d4369',
  '--onb-primary-cta-hover': '#354f7f',
  '--onb-card-shadow': '0 1px 0 rgba(255,255,255,0.03) inset',
  '--onb-control-shadow': 'inset 0 1px 2px rgba(0,0,0,0.3)',
  '--onb-quiz-shadow': 'none',
} as CSSProperties;

/** Calm light surface stack — matches marketing “off-white + white cards”. */
export const onboardingBlockThemeVarsLight = {
  '--bg': '#f3f7ff',
  '--s1': '#ffffff',
  '--s2': '#f8fbff',
  '--s3': '#eef5ff',
  '--s4': '#ffffff',
  '--line': 'rgba(37, 56, 88, 0.10)',
  '--line2': 'rgba(37, 56, 88, 0.16)',
  '--t1': '#102033',
  '--t2': '#344962',
  '--t3': '#4a5d75',
  '--onb-blue': '#3b82f6',
  '--onb-blue-soft': 'rgba(59, 130, 246, 0.14)',
  '--onb-primary-cta': '#2d4369',
  '--onb-primary-cta-hover': '#354f7f',
  '--onb-card-shadow': '0 18px 48px rgba(37,56,88,0.09), 0 1px 0 rgba(255,255,255,0.96) inset',
  '--onb-control-shadow': '0 1px 2px rgba(37,56,88,0.04), 0 0 0 1px rgba(255,255,255,0.72) inset',
  '--onb-quiz-shadow': '0 1px 2px rgba(37,56,88,0.05), 0 1px 0 rgba(255,255,255,0.82) inset',
} as CSSProperties;

/** @deprecated Prefer `useOnboardingShellTheme().style` for theme-aware surfaces. */
export const onboardingBlockThemeVars = onboardingBlockThemeVarsDark;

/** Rounded block / card (matches welcome path cards). */
export const onbCardShell =
  'rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] shadow-[var(--onb-card-shadow)]';

/** Taller path-style cards with vertical rhythm. */
export const onbPathCardShell = cn(
  onbCardShell,
  'flex min-h-[232px] flex-col justify-between gap-5 p-6 sm:min-h-[272px] sm:p-7',
);

/** Field label — sentence case, clearly above inputs (not placeholder-sized). */
export const onbFieldLabel =
  'text-sn-base font-semibold tracking-[-0.01em] text-black dark:text-[color:var(--t1)]';

/** One-line hint under a label — readable on dark backgrounds. */
export const onbFieldHelp = 'text-sn-sm leading-snug text-[color:var(--t2)]';

/** Small caps section label (e.g. TEAM SIZE). */
export const onbCapsLabel =
  'text-sn-xs font-semibold uppercase tracking-[0.12em] text-black dark:text-[color:var(--t1)]';

/** Text inputs / textareas — elevated “well” vs card surface (`--s2`). */
export function onbInputCls(hasError: boolean) {
  return cn(
    'w-full min-h-[48px] rounded-[10px] border bg-[color:var(--s4)] px-3.5 py-3 text-sn-base font-normal leading-snug text-[color:var(--t1)]',
    'shadow-[var(--onb-control-shadow)]',
    'placeholder:text-[color:color-mix(in_oklab,var(--t3)_88%,var(--t2)_12%)]',
    'outline-none transition-[border-color,box-shadow] duration-150',
    'focus:border-[color:color-mix(in_oklab,var(--onb-blue)_50%,var(--line2)_50%)] focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--onb-blue)_22%,transparent)]',
    hasError
      ? 'border-red-500/55'
      : 'border-[color:var(--line2)] hover:border-[color:color-mix(in_oklab,var(--t3)_18%,var(--line2)_82%)]',
  );
}

/** Select / dropdown — matches input well styling. */
export function onbSelectCls() {
  return cn(
    'w-full min-h-[48px] rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s4)] px-3.5 py-3 text-sn-base text-[color:var(--t1)]',
    'shadow-[var(--onb-control-shadow)]',
    'outline-none transition-[border-color,box-shadow] duration-150',
    'hover:border-[color:color-mix(in_oklab,var(--t3)_18%,var(--line2)_82%)]',
    'focus:border-[color:color-mix(in_oklab,var(--onb-blue)_55%,var(--line2)_45%)] focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--onb-blue)_22%,transparent)]',
  );
}

/**
 * Duolingo-style controls — matches company profile embedded wizard (`embInputCls`).
 * Flat fill, hairline ring, large radius; use for sequential onboarding blocks 2–3.
 */
export function onbQuizInputCls(hasError = false) {
  return cn(
    'w-full min-h-[48px] rounded-2xl bg-[color:var(--s3)] px-4 py-3 text-sn-base font-normal leading-snug text-[color:var(--t1)]',
    'shadow-[var(--onb-quiz-shadow)] ring-1 ring-[color:var(--line2)]',
    'placeholder:text-[color:color-mix(in_oklab,var(--t3)_88%,var(--t2)_12%)] placeholder:font-normal',
    'outline-none transition-[background-color,ring-color] duration-200',
    'hover:bg-[color:color-mix(in_oklab,var(--s2)_40%,var(--s3)_60%)] hover:ring-[color:color-mix(in_oklab,var(--t3)_18%,var(--line2)_82%)]',
    'focus-visible:bg-[color:var(--s4)] focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_30%,transparent)]',
    hasError
      ? 'ring-2 ring-[color:color-mix(in_oklab,#ff453a_55%,transparent)] focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,#ff453a_35%,transparent)]'
      : '',
  );
}

/** Native `<select>` — same visual language as `onbQuizInputCls`. */
export function onbQuizSelectCls() {
  return cn(
    onbQuizInputCls(false),
    'cursor-pointer appearance-none bg-[color:var(--s3)] pr-10',
  );
}

/** Primary CTA — theme blue (all onboarding forward actions). */
export const onbPrimaryCta =
  'h-12 w-full rounded-xl border-0 bg-[color:var(--onb-blue)] text-sm font-semibold text-white shadow-none transition-all hover:brightness-110 disabled:opacity-40 sm:text-sn-base';

/** Accent CTA (blue — forward steps, matches progress bar). */
export const onbAccentPrimaryCta =
  'h-12 w-full rounded-xl border-0 bg-[color:var(--onb-blue)] text-sn-base font-semibold text-white shadow-none transition-all hover:brightness-110 disabled:opacity-40 sm:h-[52px] sm:text-base';

/** Compact primary button for team onboarding steps (upload, legal, processing). */
export const onbStepPrimaryBtn =
  'h-11 w-full border-0 bg-[color:var(--onb-blue)] text-sn-base font-semibold text-white shadow-none transition-all hover:brightness-110 disabled:opacity-40 disabled:shadow-none sm:w-auto sm:min-w-[10rem]';

/** Compact secondary — no outline border; matches dark/light onboarding surfaces. */
export const onbStepSecondaryBtn =
  'h-11 w-full border-0 border-none bg-[color:var(--s3)] px-5 text-sn-base font-semibold text-[color:var(--t2)] shadow-none ring-0 transition-colors hover:border-0 hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)] focus-visible:border-0 focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_22%,transparent)] disabled:opacity-40 sm:w-auto sm:min-w-[10rem]';

/** Wizard footer — primary forward (crisp blue when enabled, clearly muted when disabled). */
export const onbWizardNextBtn =
  'inline-flex h-11 min-w-[100px] items-center justify-center gap-1.5 rounded-2xl bg-[color:var(--onb-blue)] px-5 text-sn-base font-semibold text-white shadow-[0_0_12px_rgba(59,130,246,0.22)] transition-[filter,opacity,box-shadow] hover:brightness-110 disabled:pointer-events-none disabled:bg-[color:color-mix(in_oklab,var(--onb-blue)_35%,var(--s3)_65%)] disabled:text-white/70 disabled:opacity-100 disabled:shadow-none disabled:saturate-[0.65]';

export const onbWizardPrevBtn =
  'inline-flex h-11 min-w-[92px] items-center justify-center gap-1.5 rounded-2xl bg-[color:var(--s3)] px-4 text-sn-base font-semibold text-[color:var(--t1)] ring-1 ring-[color:rgba(255,255,255,0.08)] transition-[background-color,opacity] hover:bg-[color:color-mix(in_oklab,var(--s3)_50%,var(--s4)_50%)] disabled:pointer-events-none disabled:opacity-35';

/** Secondary / enterprise-style CTA. */
export const onbSecondaryCta =
  'h-12 w-full rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] text-sm font-semibold text-[color:var(--t1)] shadow-none transition-colors hover:border-[color:var(--line2)] hover:bg-[color:var(--s4)] sm:text-sn-base';

/** Icon tile in path cards. */
export const onbIconTile =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t2)] sm:h-12 sm:w-12';

/** Wizard in-card question title */
export const onbWizardQuestionTitle =
  'text-[1.2rem] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)] sm:text-[1.28rem]';

/** Subtle badge when a field was pre-filled from sources */
export const onbPrefillBadge =
  'inline-flex items-center gap-1 rounded-full border border-[color:color-mix(in_oklab,var(--onb-blue)_22%,var(--line)_78%)] bg-[color:color-mix(in_oklab,var(--onb-blue)_8%,var(--s3)_92%)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]';

/** Industry / option chips in company setup */
export const onbChoiceChip =
  'rounded-full border px-3 py-1.5 text-sn-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_35%,transparent)]';

export const onbChoiceChipActive =
  'border-[color:color-mix(in_oklab,var(--onb-blue)_45%,var(--line2)_55%)] bg-[color:var(--s4)] text-[color:var(--t1)]';

export const onbChoiceChipInactive =
  'border-[color:var(--line2)] bg-[color:var(--s3)]/80 text-[color:var(--t2)] hover:border-[color:color-mix(in_oklab,var(--t3)_20%,var(--line2)_80%)] hover:text-[color:var(--t1)]';

/** Optional field section label */
export const onbOptionalSectionLabel =
  'text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]';
