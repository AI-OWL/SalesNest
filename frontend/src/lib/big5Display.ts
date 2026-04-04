/**
 * Big Five (OCEAN) traits are stored 0–100 in the DB and most API payloads.
 * Some older paths may still send 0–1 fractions — normalize for UI (0–100).
 */
export function big5TraitToDisplayPercent(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const onPercentScale = n > 1 ? n : n * 100;
  return Math.round(Math.min(100, Math.max(0, onPercentScale)));
}
