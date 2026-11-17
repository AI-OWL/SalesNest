import type { TutorReadSection } from '@/features/hatch-course-rooms/screenFlow/tutorShell/tutorReadSections';

export function sectionHasTeachingBody(section: TutorReadSection): boolean {
  return (section.moments ?? []).some(
    (m) => m.kind === 'point' && String(m.text ?? '').trim(),
  );
}

/** Example / Say this page — preview shows pair, not a separate heading field. */
export function isExampleStyleSection(section: TutorReadSection): boolean {
  const h = (section.heading ?? '').trim();
  if (section.goodBad?.good?.trim() || section.goodBad?.bad?.trim()) return true;
  if (/·\s*example$/i.test(h)) return true;
  return (
    !sectionHasTeachingBody(section) &&
    Boolean(h) &&
    (h.toLowerCase() === 'example' || /example$/i.test(h))
  );
}

/** Subheading shown in preview as teaching context (not the block title). */
export function teachingSectionSubheading(section: TutorReadSection): string {
  const h = (section.heading ?? '').trim();
  if (!h || isExampleStyleSection(section)) return '';
  if (/·\s*example$/i.test(h)) return '';
  return h;
}