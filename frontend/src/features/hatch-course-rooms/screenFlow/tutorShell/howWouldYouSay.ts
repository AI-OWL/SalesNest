import type { TutorReadSection } from './tutorReadSections';

export type HowWouldYouSayConfig = {
  /** Short coaching question — the setup sentence lives in `scenario`. */
  prompt: string;
  /** Buyer line or situation the learner responds to (never Say this / Not this). */
  scenario: string;
  scenarioLabel: string;
};

export type PreExampleContext = {
  topic?: string;
  prospectQuestion?: string;
  /** Teaching copy the learner already saw (first sentence used when no question). */
  situation?: string;
};

function isGenericExampleLabel(label: string): boolean {
  const trimmed = label.trim();
  return /^examples?$/i.test(trimmed);
}

/** Strip trailing "· Example" and drop generic placeholder headings. */
export function stripExampleHeading(heading?: string): string | undefined {
  const base = heading?.replace(/\s*·\s*example$/i, '').trim();
  if (!base || isGenericExampleLabel(base)) return undefined;
  return base;
}

export function topicFromBlockTitle(title?: string): string | undefined {
  const base = title
    ?.replace(/\s*·\s*example$/i, '')
    .replace(/\s+examples?\s*$/i, '')
    .trim();
  if (!base || isGenericExampleLabel(base)) return undefined;
  return base;
}

function firstSentence(text: string, maxLen = 220): string {
  const line = text.split(/\n+/).map((s) => s.trim()).find(Boolean) || text.trim();
  const match = line.match(/^(.+?[.!?])(?:\s|$)/);
  const sentence = (match?.[1] || line).trim();
  return sentence.length > maxLen ? `${sentence.slice(0, maxLen - 1).trim()}…` : sentence;
}

/** Pull a buyer line from dialogue-shaped example content (never the rep answer). */
export function extractBuyerLineFromDialogue(text: string): string | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;

  const roleQuote = trimmed.match(
    /^(?:[A-Z][A-Za-z0-9 /_-]{0,40}):\s*["“]([^"”]+)["”]/,
  );
  if (roleQuote?.[1]?.trim()) {
    const line = roleQuote[1].trim();
    return line.endsWith('?') ? line : `${line}?`;
  }

  const inlineQuote = trimmed.match(/["“]([^"”]{8,200}\?)["”]/);
  if (inlineQuote?.[1]?.trim()) return inlineQuote[1].trim();

  return undefined;
}

function mergePreExampleContext(
  ...parts: (PreExampleContext | undefined)[]
): PreExampleContext {
  const out: PreExampleContext = {};
  for (const part of parts) {
    if (!part) continue;
    if (!out.prospectQuestion && part.prospectQuestion) {
      out.prospectQuestion = part.prospectQuestion;
    }
    if (!out.situation && part.situation) out.situation = part.situation;
    if (!out.topic && part.topic) out.topic = part.topic;
  }
  return out;
}

export function hasPreExampleContext(context: PreExampleContext): boolean {
  return Boolean(
    context.topic?.trim() ||
      context.prospectQuestion?.trim() ||
      context.situation?.trim(),
  );
}

/**
 * Context from pages the learner has already seen — never from the upcoming
 * Say this / Not this lines.
 */
export function extractPreExampleContext(
  preceding?: TutorReadSection,
): PreExampleContext {
  if (!preceding) return {};

  let topic = stripExampleHeading(preceding.heading);
  let prospectQuestion: string | undefined;
  let situation: string | undefined;

  for (const m of preceding.moments) {
    const label = m.label?.trim() || '';
    const text = m.text?.trim() || '';
    if (!text) continue;

    const labelLower = label.toLowerCase();
    const isQuoteOrAvoid =
      m.kind === 'quote' ||
      m.kind === 'avoid' ||
      /^say this/i.test(labelLower) ||
      /^not this/i.test(labelLower);

    if (isQuoteOrAvoid) continue;

    const isProspectLabel = /prospect\s+asks?/i.test(labelLower);

    if (
      (isProspectLabel || (m.kind === 'point' && text.includes('?'))) &&
      text.length < 240
    ) {
      prospectQuestion = text.replace(/^["']|["']$/g, '');
      if (
        !topic &&
        label &&
        !isProspectLabel &&
        !isGenericExampleLabel(label)
      ) {
        topic = label;
      }
      continue;
    }

    if (!situation && m.kind === 'point' && text.length >= 12 && text.length <= 320) {
      situation = firstSentence(text);
    }

    if (
      !topic &&
      m.kind === 'point' &&
      label &&
      !/^tip$/i.test(labelLower) &&
      !isGenericExampleLabel(label)
    ) {
      topic = label;
    }
  }

  if (topic && isGenericExampleLabel(topic)) {
    topic = undefined;
  }

  return {
    ...(topic ? { topic } : {}),
    ...(prospectQuestion ? { prospectQuestion } : {}),
    ...(situation ? { situation } : {}),
  };
}

export function buildScenarioSentence(context: PreExampleContext): string {
  const question = context.prospectQuestion?.trim();
  if (question) {
    return question.endsWith('?') ? question : `${question}?`;
  }

  const situation = context.situation?.trim();
  if (situation) return situation;

  const topic = context.topic?.trim();
  if (topic) {
    if (topic.includes('?')) {
      return topic.endsWith('?') ? topic : `${topic}?`;
    }
    return `A prospect asks about ${topic}.`;
  }

  return 'A prospect asks a question you need to answer on the spot.';
}

/**
 * Try-first checkpoint: show a setup sentence, then a short coaching prompt.
 */
export function buildHowWouldYouSayConfig(
  context: PreExampleContext,
): HowWouldYouSayConfig {
  const scenario = buildScenarioSentence(context);
  const isQuestion = scenario.includes('?');

  return {
    prompt: 'How would you respond?',
    scenario,
    scenarioLabel: isQuestion ? 'Prospect asks' : 'Situation',
  };
}

/** Teaching-only moments from a section that also carries an example pair. */
export function teachingContextFromSection(
  section: Pick<TutorReadSection, 'heading' | 'moments' | 'preExampleContext'>,
): PreExampleContext {
  if (section.preExampleContext && hasPreExampleContext(section.preExampleContext)) {
    return section.preExampleContext;
  }
  const teachingMoments = section.moments.filter(
    (m) => m.kind === 'point' && m.text.trim(),
  );
  if (!teachingMoments.length && !section.heading) return {};
  return extractPreExampleContext({
    id: 'teach',
    heading: section.heading,
    moments: teachingMoments,
  });
}

export function makeHowWouldYouSaySection(
  examplePage: TutorReadSection,
  precedingSection?: TutorReadSection,
  options?: { blockTitle?: string },
): TutorReadSection {
  const fromPreceding = extractPreExampleContext(precedingSection);
  const fromExampleHeading = stripExampleHeading(examplePage.heading);
  const fromBlockTitle = topicFromBlockTitle(options?.blockTitle);

  const context = mergePreExampleContext(
    examplePage.preExampleContext,
    fromPreceding,
    teachingContextFromSection(examplePage),
    fromExampleHeading ? { topic: fromExampleHeading } : undefined,
    fromBlockTitle ? { topic: fromBlockTitle } : undefined,
  );

  const config = buildHowWouldYouSayConfig(context);
  const titleTopic =
    context.topic ?? fromExampleHeading ?? fromBlockTitle ?? undefined;

  return {
    id: `${examplePage.id}-hwys`,
    heading: titleTopic ? `${titleTopic} · Your turn` : 'Your turn',
    moments: [],
    howWouldYouSay: config,
  };
}

/** Insert a try-first page before every Say this / Not this page. */
export function withPreExampleCheckpoints(
  sections: TutorReadSection[],
  options?: { blockTitle?: string },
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
      out.push(makeHowWouldYouSaySection(section, prev, options));
    }
    out.push(section);
  }
  return out;
}
