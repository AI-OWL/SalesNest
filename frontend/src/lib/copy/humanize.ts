/** Friendly, readable copy helpers for UI and LLM text shown to reps and admins. */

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

export function humanizeDisplayText(text: string | null | undefined): string {
  if (!text) return ''
  return stripDashPunctuation(String(text))
    // Slug-style ids: "objection_handling" → "objection handling"
    .replace(/[_]+/g, ' ')
    // Slash compounds often lose spacing in LLM/UI copy: "Talk/listen" → "Talk / listen"
    .replace(/(\w)\/(\w)/g, '$1 / $2')
    .replace(HYPHEN_BETWEEN_WORDS, '$1 $2')
    // Fix glued words after punctuation strip left no space: "balance.Next" → "balance. Next"
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([.!?])([A-Za-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
}

export function humanizeDisplayList(items: string[] | null | undefined): string[] {
  if (!items?.length) return []
  return items.map((item) => humanizeDisplayText(item)).filter(Boolean)
}

/** Notification copy: strip word hyphens and swap em dashes for periods. */
export function humanizeNotificationText(text: string | null | undefined): string {
  return humanizeDisplayText(text)
}

export const PRACTICE_AGAIN_WITH_HATCH = 'Practice again with Hatch'
