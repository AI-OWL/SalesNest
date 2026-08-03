/**
 * Big Five / OCEAN traits may arrive as 0 to 1 (fraction) or 0 to 100 from the API.
 */
export function normalizeBig5To100(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const v = Number(value);
  if (v >= 0 && v <= 1) return Math.round(v * 100);
  return Math.round(Math.min(100, Math.max(0, v)));
}
