/**
 * Expand long read_* blocks into separate flow screens ("lessons")
 * so each chunk advances module progress like its own lesson.
 */

import type { Screen } from './screenFlowTypes';
import { isReadScreenType } from './standardReadTypes';
import { normalizeReadPayload } from './normalizeReadPayload';
import {
  resolveTutorReadSections,
  type TutorReadSection,
} from './tutorShell/tutorReadSections';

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

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Strip list keys so resolveTutorReadSections won't rebuild the full block. */
function lessonPayloadForPart(
  raw: Record<string, unknown>,
  parentId: string,
  title: string,
  section: TutorReadSection,
  partIndex: number,
  partCount: number,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...raw };
  for (const key of [
    'sections',
    'reading_sections',
    'lesson_content',
    'body',
    'key_points',
    'tips',
    'good_example',
    'bad_example',
    'goodExample',
    'badExample',
    'good_examples',
    'bad_examples',
    'good_response',
    'bad_response',
    'examples',
    'spokenBeats',
  ] as const) {
    delete next[key];
  }
  if (Array.isArray(next.content)) delete next.content;

  next.__blockTitle = title;
  next.__parentBlockId = parentId;
  next.__lessonPartIndex = partIndex;
  next.__lessonPartCount = partCount;
  next.__tutorLessonLocked = true;
  next.__tutorLessonSections = [section];
  if (section.spokenBeats?.length) next.spokenBeats = section.spokenBeats;
  return next;
}

/**
 * One DB read block → N screens when content paginates into multiple lessons.
 */
export function expandReadBlocksIntoLessons(screens: Screen[]): Screen[] {
  const out: Screen[] = [];

  for (const screen of screens) {
    if (!isReadScreenType(screen.type)) {
      out.push(screen);
      continue;
    }

    const raw = { ...asRecord(screen.payload) };
    if (raw.__tutorLessonLocked === true) {
      out.push(screen);
      continue;
    }

    const blockTitle = typeof raw.__blockTitle === 'string' ? raw.__blockTitle : null;
    const normalized = normalizeReadPayload(screen.type, raw, { blockTitle });
    const { blockTitle: title, sections } = resolveTutorReadSections(
      normalized,
      raw,
      blockTitle,
    );

    if (sections.length <= 1) {
      out.push(screen);
      continue;
    }

    sections.forEach((section, i) => {
      out.push({
        ...screen,
        id: makeReadLessonPartId(screen.id, i),
        payload: lessonPayloadForPart(
          raw,
          screen.id,
          title,
          section,
          i,
          sections.length,
        ),
      } as Screen);
    });
  }

  return out;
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
