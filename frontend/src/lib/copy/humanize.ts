/** Friendly, readable copy helpers for UI and LLM text shown to reps and admins. */

<<<<<<< HEAD
const WORD_HYPHEN = /(\w)-(\w)/g;
/** Em dash U+2014 and en dash U+2013 (code points so source stays free of those glyphs). */
const EM_OR_EN_DASH = new RegExp(`\\s*[${'\u2014'}${'\u2013'}]\\s*`, 'g');
const SPACE_HYPHEN_SPACE = /\s+-\s+/g;
=======
const HYPHEN_BETWEEN_WORDS = /(\w)-(\w)/g
/** Keep numeric ranges; rewrite as "to". */
const DIGIT_RANGE = /(\d)\s*[–—-]\s*(\d)/g

/** Remove em/en dashes and spaced hyphens used as punctuation. */
export function stripDashPunctuation(text: string): string {
  return String(text || '')
    .replace(DIGIT_RANGE, '$1 to $2')
    .replace(/\s—\s/g, '. ')
    .replace(/\s–\s/g, '. ')
    .replace(/\s-\s/g, '. ')
    .replace(/—/g, '. ')
    .replace(/–/g, '. ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .trim()
}
>>>>>>> 25f913dc10f71e06cd6fa20a6b805fe9fa0ca3c2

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
<<<<<<< HEAD
  if (!text) return '';
  return String(text)
    .split('\n')
    .map(stripHyphensInLine)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '');
=======
  if (!text) return ''
  return stripDashPunctuation(String(text))
    .replace(HYPHEN_BETWEEN_WORDS, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
>>>>>>> 25f913dc10f71e06cd6fa20a6b805fe9fa0ca3c2
}

export function humanizeDisplayList(items: string[] | null | undefined): string[] {
  if (!items?.length) return []
  return items.map((item) => humanizeDisplayText(item)).filter(Boolean)
}

/** Notification copy: same hyphen stripping as other display text. */
export function humanizeNotificationText(text: string | null | undefined): string {
<<<<<<< HEAD
  return humanizeDisplayText(text);
=======
  return humanizeDisplayText(text)
>>>>>>> 25f913dc10f71e06cd6fa20a6b805fe9fa0ca3c2
}

export const PRACTICE_AGAIN_WITH_HATCH = 'Practice again with Hatch'
