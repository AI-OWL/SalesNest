/**
 * Temporary scope for the interactive read orchestrator.
 * Only piloted modules use FlipCardStack / OrderTheFlow / etc.
 * All other modules keep the legacy static StandardReadLesson (scroll-to-complete).
 *
 * Override with NEXT_PUBLIC_HATCH_INTERACTIVE_READ_MODULES="4,7" (comma-separated order_index).
 * Set to "all" to enable every module (not recommended until reviewed).
 */

/** Your Pitch (4) + Objection Handling (7). */
export const INTERACTIVE_READ_PILOT_ORDER_INDEXES: readonly number[] = [4, 7];

export function isInteractiveReadPilotModule(orderIndex: number | null | undefined): boolean {
  const raw = process.env.NEXT_PUBLIC_HATCH_INTERACTIVE_READ_MODULES?.trim();
  if (raw === 'all') return true;
  if (orderIndex == null || !Number.isFinite(orderIndex)) return false;

  if (raw) {
    const allowed = raw
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));
    return allowed.includes(orderIndex);
  }

  return INTERACTIVE_READ_PILOT_ORDER_INDEXES.includes(orderIndex);
}
