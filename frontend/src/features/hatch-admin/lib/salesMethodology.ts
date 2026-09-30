/** Preset frameworks shown before Custom / mixed in Company Information. */
export const PRESET_METHODOLOGIES = [
  'MEDDIC',
  'Challenger Sale',
  'SPIN Selling',
  'Sandler',
  'Solution Selling',
] as const;

export type PresetMethodology = (typeof PRESET_METHODOLOGIES)[number];

/** Values for the methodology `<select>` (last option stores as Custom + optional detail). */
export const METHODOLOGY_SELECT_VALUES = [...PRESET_METHODOLOGIES, 'Custom'] as const;

export const METHODOLOGY_OPTION_LABELS: Record<string, string> = {
  Custom: 'Custom / mixed methods',
};

const PRESET_SET = new Set<string>(PRESET_METHODOLOGIES);

/** Map stored API value to the select’s value (Custom if freeform or “Custom — …”). */
export function getMethodologySelectValue(stored: string | null | undefined): string {
  const m = (stored || '').trim();
  if (!m) return '';
  if (PRESET_SET.has(m)) return m;
  return 'Custom';
}

/** Free-text description for Custom / mixed; empty if not applicable. */
export function getCustomMethodologyDetail(stored: string | null | undefined): string {
  const m = (stored || '').trim();
  if (m === 'Custom') return '';
  if (/^Custom\s*[—:]\s*/i.test(m)) return m.replace(/^Custom\s*[—:]\s*/i, '').trim();
  if (m && !PRESET_SET.has(m)) return m;
  return '';
}

export function buildCustomMethodology(detail: string): string {
  const d = detail.trim();
  return d ? `Custom — ${d}` : 'Custom';
}

const MIN_CUSTOM_LEN = 10;

/** True when the field can be saved / user can leave the Sales step. */
export function isSalesMethodologyComplete(stored: string | null | undefined): boolean {
  const m = (stored || '').trim();
  if (!m) return false;
  if (PRESET_SET.has(m)) return true;
  if (m === 'Custom') return false;
  return getCustomMethodologyDetail(m).trim().length >= MIN_CUSTOM_LEN;
}

export const CUSTOM_METHODOLOGY_MIN_LENGTH = MIN_CUSTOM_LEN;
