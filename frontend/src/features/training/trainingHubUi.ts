import { cn } from '@/lib/utils';

/** Borderless scenario tiles — depth from surface + shadow, not rims. */
export const TRAINING_SCENARIO_CARD_CLASS = cn(
  'rounded-2xl bg-[color:var(--s2)] text-[color:var(--t1)]',
  'shadow-[0_1px_0_rgba(255,255,255,0.04)_inset]',
  'transition-[background-color,box-shadow,transform] duration-200',
);

export const TRAINING_SCENARIO_CARD_HOVER_CLASS = cn(
  'hover:bg-[color:color-mix(in_oklab,var(--blue)_5%,var(--s2))]',
  'hover:shadow-[0_12px_32px_-20px_rgba(0,0,0,0.55)]',
  'active:translate-y-px',
);

export const TRAINING_FOCUS_PILL_ACTIVE =
  'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s2))] text-[color:var(--blue)]';

export const TRAINING_FOCUS_PILL_IDLE =
  'bg-[color:var(--s3)]/60 text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]';

export const TRAINING_SOFT_PANEL_CLASS = 'rounded-2xl bg-[color:var(--s2)]/70 p-6 sm:p-7';

/** @deprecated Use {@link TRAINING_SOFT_PANEL_CLASS} — kept for older Training Hub bundles. */
export const HUB_SECTION_CLASS = TRAINING_SOFT_PANEL_CLASS;

/** DISC persona chips on Training Hub scenario tiles — readable in light + dark. */
export const TRAINING_DISC_CHIP_CLASS = {
  D: cn('bg-rose-500/12', 'text-rose-800 dark:text-rose-300'),
  I: cn('bg-amber-500/12', 'text-amber-800 dark:text-amber-300'),
  S: cn('bg-blue-500/12', 'text-blue-800 dark:text-blue-300'),
  C: cn('bg-violet-500/12', 'text-violet-800 dark:text-violet-300'),
} as const;

/** Standalone DISC text color (no card-scoped CSS var needed) — pairs with {@link TRAINING_DISC_CHIP_CLASS}. */
export const TRAINING_DISC_SOLID_TEXT_CLASS = {
  D: 'text-rose-800 dark:text-rose-300',
  I: 'text-amber-800 dark:text-amber-300',
  S: 'text-blue-800 dark:text-blue-300',
  C: 'text-violet-800 dark:text-violet-300',
} as const;

/** Full-card DISC surface — see `.training-disc-card--*` in globals.css (opaque fills). */
export const TRAINING_DISC_CARD_SURFACE_CLASS = 'training-disc-card';

export const TRAINING_DISC_CARD_CLASS = {
  D: 'training-disc-card--d',
  I: 'training-disc-card--i',
  S: 'training-disc-card--s',
  C: 'training-disc-card--c',
} as const;

/** Hover: lift via shadow only — neutral border from `.training-disc-card`. */
const TRAINING_DISC_CARD_HOVER =
  'hover:border-[color:var(--line2)] hover:shadow-[0_12px_32px_-20px_rgba(16,24,40,0.18)] dark:hover:shadow-[0_12px_32px_-20px_rgba(0,0,0,0.55)]';

export const TRAINING_DISC_CARD_HOVER_CLASS = {
  D: TRAINING_DISC_CARD_HOVER,
  I: TRAINING_DISC_CARD_HOVER,
  S: TRAINING_DISC_CARD_HOVER,
  C: TRAINING_DISC_CARD_HOVER,
} as const;

export const TRAINING_DISC_TEXT_CLASS = {
  D: 'text-[color:var(--training-disc-accent)]',
  I: 'text-[color:var(--training-disc-accent)]',
  S: 'text-[color:var(--training-disc-accent)]',
  C: 'text-[color:var(--training-disc-accent)]',
} as const;

export const TRAINING_DISC_PILL_CLASS = cn(
  'text-[color:var(--training-disc-accent)] ring-1 ring-inset',
  'bg-[color:color-mix(in_oklab,var(--training-disc-accent)_10%,var(--s1))]',
  'ring-[color:color-mix(in_oklab,var(--training-disc-accent)_16%,transparent)]',
  'dark:bg-[color:color-mix(in_oklab,var(--training-disc-accent)_12%,var(--s3))]',
  'dark:ring-[color:color-mix(in_oklab,var(--training-disc-accent)_18%,transparent)]',
);

export type TrainingDiscKey = keyof typeof TRAINING_DISC_CARD_CLASS;

const DISC_LETTER = /^([DISC])(?:[-_\s]?TYPE)?$/;

export function trainingDiscKey(raw: string | null | undefined): TrainingDiscKey | null {
  const key = raw?.trim().toUpperCase();
  if (!key) return null;
  const letter = DISC_LETTER.exec(key)?.[1] as TrainingDiscKey | undefined;
  if (letter) return letter;
  if (key.startsWith('DOMINANT') || key.startsWith('DRIVER')) return 'D';
  if (key.startsWith('INFLUEN') || key.startsWith('EXPRESS')) return 'I';
  if (key.startsWith('STEADY') || key.startsWith('STABLE')) return 'S';
  if (key.startsWith('CONSCIENT') || key.startsWith('ANALYT')) return 'C';
  return null;
}

const DISC_CYCLE: TrainingDiscKey[] = ['D', 'I', 'S', 'C'];

function discFromTags(tags: string[] | undefined): TrainingDiscKey | null {
  if (!tags?.length) return null;
  for (const tag of tags) {
    const t = tag.trim().toUpperCase();
    const letter = DISC_LETTER.exec(t)?.[1] as TrainingDiscKey | undefined;
    if (letter) return letter;
    if (t.includes('DOMINANT') || t.includes('D-TYPE')) return 'D';
    if (t.includes('INFLUEN') || t.includes('I-TYPE')) return 'I';
    if (t.includes('STEADY') || t.includes('S-TYPE')) return 'S';
    if (t.includes('CONSCIENT') || t.includes('C-TYPE')) return 'C';
  }
  return null;
}

/** Title/description hints — avoid loose words like "direct" that skew everything to D. */
function discFromSearchText(text: string): TrainingDiscKey | null {
  const upper = text.toUpperCase();
  if (/\bDOMINANT\b/.test(upper)) return 'D';
  if (/\bINFLUENTIAL\b|\bINFLUENCER\b|\bEXPRESSIVE\b/.test(upper)) return 'I';
  if (/\bSTEADY\b|\bSTABLE\b|\bSLOW[- ]AND[- ]STEADY\b/.test(upper)) return 'S';
  if (/\bCONSCIENTIOUS\b|\bANALYTICAL\b/.test(upper)) return 'C';
  return null;
}

function discFromStableId(id: string): TrainingDiscKey {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash + id.charCodeAt(i) * (i + 1)) % DISC_CYCLE.length;
  }
  return DISC_CYCLE[hash]!;
}

/** Every Training Hub scenario card gets a DISC color (API field, text, or stable id). */
export function resolveScenarioDiscKey(scenario: {
  id: string;
  persona_disc_type?: string | null;
  title?: string;
  description?: string | null;
  persona_name?: string;
  tags?: string[];
}): TrainingDiscKey {
  const fromApi = trainingDiscKey(scenario.persona_disc_type);
  if (fromApi) return fromApi;

  const fromTags = discFromTags(scenario.tags);
  if (fromTags) return fromTags;

  const haystack = [scenario.title, scenario.description, scenario.persona_name]
    .filter(Boolean)
    .join(' ');
  const fromText = discFromSearchText(haystack);
  if (fromText) return fromText;

  return discFromStableId(scenario.id);
}

export const TRAINING_DISC_RING_CLASS = {
  D: 'ring-[color:var(--line2)]',
  I: 'ring-[color:var(--line2)]',
  S: 'ring-[color:var(--line2)]',
  C: 'ring-[color:var(--line2)]',
} as const;

/** Avatar chip tinted by DISC accent — matches `TRAINING_DISC_PILL_CLASS`'s mix ratio. */
export const TRAINING_DISC_AVATAR_CLASS = cn(
  'text-[color:var(--training-disc-accent)]',
  'bg-[color:color-mix(in_oklab,var(--training-disc-accent)_16%,var(--s1))]',
  'dark:bg-[color:color-mix(in_oklab,var(--training-disc-accent)_20%,var(--s3))]',
  'ring-2 ring-[color:color-mix(in_oklab,var(--training-disc-accent)_22%,transparent)]',
);

/** 1–3 filled dots: how tough a scenario is, same wording used across the Training Hub. */
const DIFFICULTY_DOT_COUNT: Record<string, number> = { easy: 1, medium: 2, hard: 3 };

export function trainingDifficultyDotCount(difficulty: string | null | undefined): number {
  const key = difficulty?.trim().toLowerCase() ?? '';
  return DIFFICULTY_DOT_COUNT[key] ?? 2;
}

export function formatTrainingDifficulty(difficulty: string | null | undefined): string {
  const trimmed = difficulty?.trim().toLowerCase() ?? '';
  if (!trimmed) return 'Medium';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}
