/** Friendly, readable copy helpers for UI and LLM text shown to reps and admins. */

const HYPHEN_BETWEEN_WORDS = /(\w)-(\w)/g;

export function humanizeDisplayText(text: string | null | undefined): string {
  if (!text) return '';
  return String(text)
    .replace(HYPHEN_BETWEEN_WORDS, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

export function humanizeDisplayList(items: string[] | null | undefined): string[] {
  if (!items?.length) return [];
  return items.map((item) => humanizeDisplayText(item)).filter(Boolean);
}

/** Notification copy: strip word hyphens and swap em dashes for periods. */
export function humanizeNotificationText(text: string | null | undefined): string {
  if (!text) return '';
  return humanizeDisplayText(String(text).replace(/\s—\s/g, '. '));
}

export const PRACTICE_AGAIN_WITH_HATCH = 'Practice again with Hatch';
