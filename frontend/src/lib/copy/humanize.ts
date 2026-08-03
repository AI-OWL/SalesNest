/** Friendly, readable copy helpers for UI and LLM text shown to reps and admins. */

const WORD_HYPHEN = /(\w)-(\w)/g;
/** Em dash U+2014 and en dash U+2013 (code points so source stays free of those glyphs). */
const EM_OR_EN_DASH = new RegExp(`\\s*[${'\u2014'}${'\u2013'}]\\s*`, 'g');
const SPACE_HYPHEN_SPACE = /\s+-\s+/g;

function stripHyphensInLine(line: string): string {
  let out = line;
  let prev = '';
  // Split compound words (e.g. follow-up-call → follow up call).
  while (out !== prev) {
    prev = out;
    out = out.replace(WORD_HYPHEN, '$1 $2');
  }
  return out
    .replace(EM_OR_EN_DASH, ', ')
    .replace(SPACE_HYPHEN_SPACE, ', ')
    .replace(/[ \t\f\v]+/g, ' ')
    .trim();
}

/**
 * Strip hyphens / dashes from display copy.
 * Word hyphens become spaces; em/en dashes and " - " separators become commas.
 * Newlines are preserved for multi-paragraph UI text.
 */
export function humanizeDisplayText(text: string | null | undefined): string {
  if (!text) return '';
  return String(text)
    .split('\n')
    .map(stripHyphensInLine)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '');
}

export function humanizeDisplayList(items: string[] | null | undefined): string[] {
  if (!items?.length) return [];
  return items.map((item) => humanizeDisplayText(item)).filter(Boolean);
}

/** Notification copy: same hyphen stripping as other display text. */
export function humanizeNotificationText(text: string | null | undefined): string {
  return humanizeDisplayText(text);
}

export const PRACTICE_AGAIN_WITH_HATCH = 'Practice again with Hatch';
