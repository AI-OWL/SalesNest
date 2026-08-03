/** Team onboarding free-text guard , overflow users attach a document instead. */
export const MAX_ONBOARDING_TEXT_WORDS = 400;

export function countWords(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

export function wordsOverLimit(s: string): number {
  return Math.max(0, countWords(s) - MAX_ONBOARDING_TEXT_WORDS);
}
