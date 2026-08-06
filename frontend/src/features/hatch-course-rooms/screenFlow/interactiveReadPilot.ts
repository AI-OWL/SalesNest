/**
 * Temporary scope for the interactive read orchestrator.
 * Only modules listed in NEXT_PUBLIC_HATCH_INTERACTIVE_READ_MODULES use
 * FlipCardStack / OrderTheFlow / etc. Everyone else uses StaticReadLesson
 * (scroll-to-complete).
 *
 * Pilot paused: unset / empty env → interactive OFF for all modules.
 * Re-enable with NEXT_PUBLIC_HATCH_INTERACTIVE_READ_MODULES="4,7"
 * (comma-separated order_index), or "all" (not recommended until reviewed).
 */

/** Historical pilot targets — Your Pitch (4) + Objection Handling (7). */
export const INTERACTIVE_READ_PILOT_ORDER_INDEXES: readonly number[] = [4, 7];

export function isInteractiveReadPilotModule(orderIndex: number | null | undefined): boolean {
  const raw = process.env.NEXT_PUBLIC_HATCH_INTERACTIVE_READ_MODULES?.trim();
  if (!raw) return false;
  if (raw === 'all') return true;
  if (orderIndex == null || !Number.isFinite(orderIndex)) return false;

  const allowed = raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
  return allowed.includes(orderIndex);
}
