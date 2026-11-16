/**
 * Single place to decide which editor shell a lesson block uses.
 * Preview (adaptBlock + TutorReadShell) and the admin editor must share pagination rules.
 */

import { isCheckpointBlockType } from '@/features/hatch-course-rooms/screenFlow/checkpoints/checkpointTypes';
import type { TutorReadSection } from '@/features/hatch-course-rooms/screenFlow/tutorShell/tutorReadSections';
import { isQuizLikeCheckpointBlock } from '@/features/hatch-course/lib/quizCheckpointBridge';

export function isReadLikeBlockType(blockType: string): boolean {
  return (
    blockType === 'read' ||
    blockType === 'read_personality_types' ||
    blockType.startsWith('read_')
  );
}

export type LessonEditorPrimary =
  | 'learner_preview_only'
  | 'checkpoint'
  | 'structured_form'
  | 'json';

export function resolveLessonEditorPrimary(blockType: string): LessonEditorPrimary {
  if (isCheckpointBlockType(blockType) || isQuizLikeCheckpointBlock(blockType)) {
    return 'checkpoint';
  }
  return 'structured_form';
}

/** Learner try-first page inside a read block (not its own content block). */
export function isTutorHowWouldYouSaySection(
  section: TutorReadSection | null | undefined,
): boolean {
  return Boolean(section?.howWouldYouSay);
}

export function tutorReadPageKind(
  sections: TutorReadSection[],
  pageIndex: number,
): 'how_would_you_say' | 'read_section' | 'empty' {
  if (!sections.length) return 'empty';
  const idx = Math.min(Math.max(pageIndex, 0), sections.length - 1);
  const section = sections[idx];
  if (isTutorHowWouldYouSaySection(section)) return 'how_would_you_say';
  return 'read_section';
}