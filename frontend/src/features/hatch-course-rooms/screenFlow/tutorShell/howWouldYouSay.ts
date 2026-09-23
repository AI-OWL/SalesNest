import type { TutorReadSection } from './tutorReadSections';

export type HowWouldYouSayConfig = {
  prompt: string;
  /** Weak line or buyer context shown above the input. */
  scenario?: string;
};

export function buildHowWouldYouSayConfig(
  goodBad: NonNullable<TutorReadSection['goodBad']>,
  heading?: string,
): HowWouldYouSayConfig {
  const bad = goodBad.bad?.trim();
  const good = goodBad.good?.trim();
  const topic = heading?.replace(/\s*·\s*example$/i, '').trim();

  if (bad) {
    return {
      prompt: topic
        ? `How would you say this for ${topic}?`
        : 'How would you say this instead?',
      scenario: bad,
    };
  }
  if (good) {
    return {
      prompt: topic
        ? `How would you phrase this for ${topic}?`
        : 'How would you say this in your own words?',
    };
  }
  return {
    prompt: 'How would you say this?',
  };
}

export function makeHowWouldYouSaySection(
  examplePage: TutorReadSection,
): TutorReadSection {
  const gb = examplePage.goodBad;
  if (!gb) {
    return {
      id: `${examplePage.id}-hwys`,
      heading: examplePage.heading,
      moments: [],
      howWouldYouSay: { prompt: 'How would you say this?' },
    };
  }
  const config = buildHowWouldYouSayConfig(gb, examplePage.heading);
  const baseHeading = examplePage.heading?.replace(/\s*·\s*Example$/i, '').trim();
  return {
    id: `${examplePage.id}-hwys`,
    heading: baseHeading ? `${baseHeading} · Your turn` : 'Your turn',
    moments: [],
    howWouldYouSay: config,
  };
}

/** Insert a try-first page before every Say this / Not this page. */
export function withPreExampleCheckpoints(
  sections: TutorReadSection[],
): TutorReadSection[] {
  const out: TutorReadSection[] = [];
  for (const section of sections) {
    if (section.howWouldYouSay) {
      out.push(section);
      continue;
    }
    const hasPair = Boolean(
      section.goodBad?.good?.trim() || section.goodBad?.bad?.trim(),
    );
    const prev = out[out.length - 1];
    const alreadyPrefixed = prev?.howWouldYouSay != null;
    if (hasPair && !alreadyPrefixed) {
      out.push(makeHowWouldYouSaySection(section));
    }
    out.push(section);
  }
  return out;
}
