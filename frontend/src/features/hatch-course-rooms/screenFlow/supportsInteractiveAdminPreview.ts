/**
 * Admin live-preview: which screen types need click-through (brief → live, rounds, etc.).
 *
 * Detection is by architecture family, not a per-activity enum — any `activity_*` /
 * `arena_*` / `situation_brief*` ScreenContent branch mounts a component that owns
 * internal phase/round/step state. Single-screen types (read, quiz, intro, complete,
 * notes, module assessment) stay static.
 */
export function supportsInteractiveAdminPreview(screenType: string): boolean {
  if (screenType.startsWith("activity_")) return true;
  if (screenType.startsWith("arena_")) return true;
  if (screenType.startsWith("situation_brief")) return true;
  if (screenType.startsWith("checkpoint_")) return true;
  return false;
}
