import { normalizeReadPayload } from '@/features/hatch-course-rooms/screenFlow/normalizeReadPayload';
import { resolveTutorReadSections } from '@/features/hatch-course-rooms/screenFlow/tutorShell/tutorReadSections';
import type { TutorReadSection } from '@/features/hatch-course-rooms/screenFlow/tutorShell/tutorReadSections';
import { isReadLikeBlockType } from '@/features/hatch-course/lib/lessonEditorRouting';

export { isReadLikeBlockType as isReadLikeBlockTypeForEditor };

/**
 * Same paginated sections as TutorReadShell (including auto How would you respond? pages).
 */
export function resolveReadEditorSections(
  blockType: string,
  content: Record<string, unknown>,
  blockTitle?: string | null,
): TutorReadSection[] {
  if (!isReadLikeBlockType(blockType)) return [];

  try {
    const payload = normalizeReadPayload(blockType, content, {
      blockTitle: blockTitle?.trim() || undefined,
    });
    const { sections } = resolveTutorReadSections(payload, content, blockTitle);
    return sections.filter(
      (s) =>
        Boolean(s.howWouldYouSay) ||
        (s.moments?.some((m) => String(m.text ?? '').trim()) ?? false) ||
        Boolean(s.goodBad?.good?.trim()) ||
        Boolean(s.goodBad?.bad?.trim()),
    );
  } catch {
    return [];
  }
}