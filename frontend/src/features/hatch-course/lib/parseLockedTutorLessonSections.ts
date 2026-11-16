import type { StandardReadMoment, StandardReadMomentKind } from '@/features/hatch-course-rooms/screenFlow/standardReadTypes';
import type { HowWouldYouSayConfig } from '@/features/hatch-course-rooms/screenFlow/tutorShell/howWouldYouSay';
import type { TutorReadSection } from '@/features/hatch-course-rooms/screenFlow/tutorShell/tutorReadSections';

function momentKind(raw: unknown): StandardReadMomentKind {
  return raw === 'quote' || raw === 'avoid' ? raw : 'point';
}

function parseMoment(raw: unknown): StandardReadMoment | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const text = typeof rec.text === 'string' ? rec.text : '';
  return {
    kind: momentKind(rec.kind),
    label: typeof rec.label === 'string' ? rec.label : undefined,
    text,
    caption: typeof rec.caption === 'string' ? rec.caption : undefined,
  };
}

function parseHowWouldYouSay(raw: unknown): HowWouldYouSayConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const prompt = typeof rec.prompt === 'string' ? rec.prompt : '';
  const scenario = typeof rec.scenario === 'string' ? rec.scenario : '';
  const scenarioLabel = typeof rec.scenarioLabel === 'string' ? rec.scenarioLabel : '';
  if (!prompt.trim() && !scenario.trim()) return undefined;
  return {
    prompt: prompt.trim() || 'How would you respond?',
    scenario: scenario.trim(),
    scenarioLabel: scenarioLabel.trim() || 'Situation',
  };
}

function parseGoodBad(raw: unknown): TutorReadSection['goodBad'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const good = typeof rec.good === 'string' ? rec.good : '';
  const bad = typeof rec.bad === 'string' ? rec.bad : '';
  const goodWhy = typeof rec.goodWhy === 'string' ? rec.goodWhy : '';
  const badWhy = typeof rec.badWhy === 'string' ? rec.badWhy : '';
  if (!good.trim() && !bad.trim() && !goodWhy.trim() && !badWhy.trim()) return undefined;
  return {
    good,
    bad: bad || undefined,
    goodWhy: goodWhy || undefined,
    badWhy: badWhy || undefined,
  };
}

/** Locked tutor pagination stored on the block — same shape the learner preview paginates. */
export function parseLockedTutorLessonSections(content: Record<string, unknown>): TutorReadSection[] | null {
  if (content.__tutorLessonLocked !== true) return null;
  const raw = content.__tutorLessonSections;
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const sections: TutorReadSection[] = [];
  raw.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Record<string, unknown>;
    const momentsRaw = Array.isArray(rec.moments) ? rec.moments : [];
    const moments = momentsRaw.map(parseMoment).filter((m): m is StandardReadMoment => m != null);
    const howWouldYouSay = parseHowWouldYouSay(rec.howWouldYouSay);
    if (!moments.length && !howWouldYouSay) return;
    sections.push({
      id: typeof rec.id === 'string' && rec.id.trim() ? rec.id : `tutor-sec-${index}`,
      heading: typeof rec.heading === 'string' && rec.heading.trim() ? rec.heading : undefined,
      moments: moments.length ? moments : [],
      goodBad: parseGoodBad(rec.goodBad),
      ...(howWouldYouSay ? { howWouldYouSay } : {}),
    });
  });

  return sections.length > 0 ? sections : null;
}

export function contentUsesLockedTutorLessonSections(content: Record<string, unknown>): boolean {
  return parseLockedTutorLessonSections(content) != null;
}