/**
 * Read-block helpers. One DB block stays one flow screen; TutorReadShell paginates
 * Continue pages in-memory (MAX_TEACHING_CHARS), matching other read modules.
 */

import type { Screen } from './screenFlowTypes';

export const READ_LESSON_PART_SUFFIX = '__part_';

export function makeReadLessonPartId(parentBlockId: string, partIndex: number): string {
  return `${parentBlockId}${READ_LESSON_PART_SUFFIX}${partIndex}`;
}

export function parseReadLessonPartId(
  screenId: string,
): { parentId: string; partIndex: number } | null {
  const idx = screenId.lastIndexOf(READ_LESSON_PART_SUFFIX);
  if (idx <= 0) return null;
  const parentId = screenId.slice(0, idx);
  const partIndex = Number(screenId.slice(idx + READ_LESSON_PART_SUFFIX.length));
  if (!parentId || !Number.isFinite(partIndex) || partIndex < 0) return null;
  return { parentId, partIndex };
}

export function parentBlockIdOfScreen(screen: Screen | undefined): string | null {
  if (!screen) return null;
  const raw =
    screen.payload && typeof screen.payload === 'object' && !Array.isArray(screen.payload)
      ? (screen.payload as Record<string, unknown>)
      : null;
  if (typeof raw?.__parentBlockId === 'string' && raw.__parentBlockId.trim()) {
    return raw.__parentBlockId.trim();
  }
  const parsed = parseReadLessonPartId(screen.id);
  return parsed?.parentId ?? screen.id;
}

export function isLastReadLessonPart(screen: Screen | undefined): boolean {
  if (!screen) return true;
  const raw =
    screen.payload && typeof screen.payload === 'object' && !Array.isArray(screen.payload)
      ? (screen.payload as Record<string, unknown>)
      : null;
  const index = Number(raw?.__lessonPartIndex);
  const count = Number(raw?.__lessonPartCount);
  if (!Number.isFinite(index) || !Number.isFinite(count) || count <= 1) {
    return !parseReadLessonPartId(screen.id);
  }
  return index >= count - 1;
}

/**
 * Keep one DB read block as one learner screen (scroll, no extra Continue pages).
 */
export function expandReadBlocksIntoLessons(screens: Screen[]): Screen[] {
  return screens;
}

export function findScreenIndexForBlockId(
  screens: Screen[],
  blockId: string,
): number {
  const exact = screens.findIndex((s) => s.id === blockId);
  if (exact >= 0) return exact;
  return screens.findIndex(
    (s) =>
      s.id.startsWith(`${blockId}${READ_LESSON_PART_SUFFIX}`) ||
      parentBlockIdOfScreen(s) === blockId,
  );
}
