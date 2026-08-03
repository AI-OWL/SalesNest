/** Generic coaching lines , never auto-apply as field values. */
const GENERIC_ANSWER_PATTERNS = [
  /choose a niche/i,
  /add your own answer/i,
  /type your answer/i,
  /attach a document/i,
  /ai suggestions unavailable/i,
  /optional one-line tip/i,
  /pick the closest option/i,
  /describe in your own words/i,
];

export function isGenericSuggestion(text: string): boolean {
  const t = text.trim();
  if (t.length < 12) return true;
  return GENERIC_ANSWER_PATTERNS.some((p) => p.test(t));
}

/** Prefer the longest substantive suggestion for auto-fill. */
export function pickBestSuggestion(suggestions: string[]): string {
  const substantive = suggestions.map((s) => s.trim()).filter((s) => s && !isGenericSuggestion(s));
  if (!substantive.length) return suggestions[0]?.trim() ?? '';
  return substantive.sort((a, b) => b.length - a.length)[0];
}
