/**
 * Omit lesson_video screens/blocks from navigation without deleting module content.
 * Learner flow and admin module editor both use these helpers; DB rows stay intact.
 */

import type { Screen } from "./screenFlowTypes";

const LESSON_VIDEO_TYPE = "lesson_video";

export function isLessonVideoScreen(screen: Screen | undefined): boolean {
  return (screen as { type?: string } | undefined)?.type === LESSON_VIDEO_TYPE;
}

/** Drop lesson_video screens from the learner navigation list. */
export function filterLessonVideoScreens(screens: Screen[]): Screen[] {
  return screens.filter((s) => !isLessonVideoScreen(s));
}

/** Coach intro is only shown when Hatch Coach is on. */
export function filterTutorWelcomeIfCoachOff(
  screens: Screen[],
  coachEnabled: boolean,
): Screen[] {
  if (coachEnabled) return screens;
  return screens.filter((s) => s.type !== "tutor_welcome");
}

/**
 * Map an index from the full module screen list (including videos) to the
 * learner-visible list. When the target is a lesson_video, land on the next
 * non-video screen instead.
 */
export function mapFullFlowIndexToLearnerIndex(
  fullScreens: Screen[],
  fullIndex: number,
  learnerScreens: Screen[],
): number {
  if (learnerScreens.length === 0) return 0;
  if (fullScreens.length === 0) return 0;

  const clamped = Math.min(Math.max(0, fullIndex), fullScreens.length - 1);

  for (let i = clamped; i < fullScreens.length; i++) {
    const candidate = fullScreens[i];
    if (isLessonVideoScreen(candidate)) continue;
    const idx = learnerScreens.findIndex((s) => s.id === candidate.id);
    if (idx >= 0) return idx;
  }

  for (let i = clamped - 1; i >= 0; i--) {
    const candidate = fullScreens[i];
    if (isLessonVideoScreen(candidate)) continue;
    const idx = learnerScreens.findIndex((s) => s.id === candidate.id);
    if (idx >= 0) return idx;
  }

  return 0;
}

/** Block ids for persisted lesson_video rows (skip synthetic adapter placeholders). */
export function persistedLessonVideoBlockIds(screens: Screen[]): string[] {
  return screens
    .filter((s) => isLessonVideoScreen(s))
    .map((s) => s.id.trim())
    .filter((id) => id.length > 0 && !id.startsWith("video-slot-"));
}
