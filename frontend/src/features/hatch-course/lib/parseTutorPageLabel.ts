/** TutorReadShell pageLabel is e.g. "2/5" (1-based). */
export function parseTutorPageLabel(pageLabel: string | null | undefined): number {
  if (!pageLabel?.trim()) return 0;
  const m = /^(\d+)\s*\/\s*(\d+)/.exec(pageLabel.trim());
  if (!m) return 0;
  const page = Number.parseInt(m[1] ?? '', 10);
  return Number.isFinite(page) && page > 0 ? page - 1 : 0;
}