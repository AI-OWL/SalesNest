/**
 * Split raw read-block JSON into paginated sections for TutorReadShell.
 * Content-driven good/bad detection; block-level pairs attach to the last section.
 */

import type { StandardReadMoment, StandardReadPayload } from '../standardReadTypes';
import { PENDING_TEXT } from '../normalizeReadPayload';
import { sanitizeReadMoments } from '../sanitizeReadCaptions';
import {
  COACH_CLEAN_BEAT_MAX_LEN,
  buildScopedPageBeats,
  buildExamplePageSpokenBeats,
  chunkNarratableText,
  fitsCleanCoachBeat,
} from './coach/spokenBeats';
import {
  withPreExampleCheckpoints,
  teachingContextFromSection,
  topicFromBlockTitle,
  type HowWouldYouSayConfig,
  type PreExampleContext,
} from './howWouldYouSay';

export type TutorReadSection = {
  id: string;
  heading?: string;
  moments: StandardReadMoment[];
  /** Auto-inserted try-first page before the next Say this / Not this screen. */
  howWouldYouSay?: HowWouldYouSayConfig;
  /** Detected Say this / Not this for this section (content-driven). */
  goodBad?: {
    good: string;
    bad?: string;
    /** Why the strong line works (spoken + optional card caption). */
    goodWhy?: string;
    /** Why the weak line fails (spoken + optional card caption). */
    badWhy?: string;
  };
  /** Coach spoken beats attached at generation (verbatim body + bookends). */
  spokenBeats?: string[];
  /** Teaching context captured when splitting an example from its lesson body. */
  preExampleContext?: PreExampleContext;
};

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonRecord)
    : {};
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function digRoot(raw: JsonRecord): JsonRecord {
  let current = { ...raw };
  // Feature 1: nested comprehension pack — never treat as lesson pagination.
  delete current.postReadCheck;
  const nested = asRecord(current.payload);
  if (Object.keys(nested).length) {
    const { postReadCheck: _prc, ...restNested } = nested;
    void _prc;
    current = { ...current, ...restNested };
  }

  const screen = asRecord(current.screen);
  if (Object.keys(screen).length) {
    const screenContent = screen.content;
    // Match normalizeReadPayload: screen.content[] → sections (confidence live shape).
    if (Array.isArray(screenContent)) {
      current = {
        ...current,
        title: str(screen.title) || str(current.title),
        sections: screenContent,
      };
      for (const key of [
        'good_example',
        'bad_example',
        'goodExample',
        'badExample',
      ] as const) {
        if (screen[key] !== undefined) current[key] = screen[key];
      }
    } else {
      current = {
        ...current,
        ...screen,
        title: str(screen.title) || str(current.title),
      };
    }
    delete current.screen;
  }

  const content = current.content;
  if (Array.isArray(content)) {
    // leave as content array — also promote to sections when missing
    if (!asList(current.sections).length) {
      current.sections = content;
    }
  } else if (content && typeof content === 'object') {
    const c = asRecord(content);
    current = {
      ...current,
      ...c,
      title: str(c.title) || str(current.title),
    };
    if (!Array.isArray(current.sections) && Array.isArray(c.sections)) {
      current.sections = c.sections;
    }
    if (!Array.isArray(current.body) && Array.isArray(c.body)) {
      current.body = c.body;
    }
  }

  return current;
}

function dialogueText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  const row = asRecord(value);
  return (
    str(row.dialogue) ||
    str(row.rep_response) ||
    str(row.response) ||
    str(row.body) ||
    str(row.text) ||
    str(row.content) ||
    str(row.script)
  );
}

function extractGoodBad(source: JsonRecord): { good: string; bad?: string } | null {
  const good =
    dialogueText(source.good_example) ||
    dialogueText(source.goodExample) ||
    dialogueText(source.good_response) ||
    dialogueText(source.goodResponse) ||
    (asList(source.good_examples)[0] != null
      ? dialogueText(asList(source.good_examples)[0])
      : '') ||
    (asList(source.goodExamples)[0] != null
      ? dialogueText(asList(source.goodExamples)[0])
      : '') ||
    dialogueText(asRecord(source.examples).good_example) ||
    dialogueText(asRecord(source.examples).goodExample) ||
    dialogueText(asRecord(source.examples).strong);

  const bad =
    dialogueText(source.bad_example) ||
    dialogueText(source.badExample) ||
    dialogueText(source.bad_response) ||
    dialogueText(source.badResponse) ||
    (asList(source.bad_examples)[0] != null
      ? dialogueText(asList(source.bad_examples)[0])
      : '') ||
    (asList(source.badExamples)[0] != null
      ? dialogueText(asList(source.badExamples)[0])
      : '') ||
    dialogueText(asRecord(source.examples).bad_example) ||
    dialogueText(asRecord(source.examples).badExample) ||
    dialogueText(asRecord(source.examples).weak) ||
    undefined;

  if (!good) return null;
  return { good, ...(bad ? { bad } : {}) };
}

function rowToMoment(row: JsonRecord): StandardReadMoment | null {
  const heading =
    str(row.heading) || str(row.section_heading) || str(row.title) || undefined;
  const items = asList(row.items)
    .map((i) => str(i))
    .filter(Boolean);
  const body =
    str(row.body) ||
    str(row.section_body) ||
    str(row.text) ||
    str(row.content);
  const list = items.length
    ? items.map((item) => `• ${item.replace(/^\s*[•*-]\s+/, '')}`).join('\n')
    : '';
  const text = [body, list].filter(Boolean).join('\n\n');
  if (!text) return null;
  return {
    kind: 'point',
    ...(heading ? { label: heading } : {}),
    text,
  };
}

function spokenBeatsFrom(value: unknown): string[] | undefined {
  const beats = asList(value)
    .map((b) => (typeof b === 'string' ? b.trim() : ''))
    .filter(Boolean);
  return beats.length >= 2 ? beats : undefined;
}

function listToSections(
  items: unknown[],
  idPrefix: string,
): TutorReadSection[] {
  const out: TutorReadSection[] = [];
  items.forEach((item, i) => {
    if (typeof item === 'string' && item.trim()) {
      out.push({
        id: `${idPrefix}-${i}`,
        moments: [{ kind: 'point', text: item.trim() }],
      });
      return;
    }
    const row = asRecord(item);
    const moment = rowToMoment(row);
    if (!moment) return;
    const localGb = extractGoodBad(row);
    const spokenBeats = spokenBeatsFrom(row.spokenBeats);
    out.push({
      id: `${idPrefix}-${i}`,
      heading: moment.label,
      moments: [moment],
      ...(localGb ? { goodBad: localGb } : {}),
      ...(spokenBeats ? { spokenBeats } : {}),
    });
  });
  return out;
}

function columnsToSections(cols: unknown[]): TutorReadSection[] {
  const out: TutorReadSection[] = [];
  cols.forEach((col, i) => {
    const row = asRecord(col);
    const heading =
      str(row.heading) || str(row.title) || str(row.label) || str(row.name);
    const moments: StandardReadMoment[] = [];
    // Generator often returns { text } / { content }; DNA uses { body } + labeled lists.
    const body =
      str(row.body) ||
      str(row.text) ||
      str(row.copy) ||
      (typeof row.content === 'string' ? str(row.content) : '');
    if (body) {
      moments.push({
        kind: 'point',
        ...(heading ? { label: heading } : {}),
        text: body,
      });
    }
    const groups: Array<[string, unknown]> = [
      [str(row.introduceLabel) || 'Key points', row.introduceItems],
      [str(row.explainLabel) || 'Why this matters', row.explainItems],
      [str(row.focusLabel) || 'Key focus areas', row.focusItems],
    ];
    groups.forEach(([label, rawItems]) => {
      const items = asList(rawItems)
        .map((item) => str(item))
        .filter(Boolean);
      if (!items.length) return;
      moments.push({
        kind: 'point',
        label,
        text: items.map((item) => `• ${item.replace(/^\s*[•*-]\s+/, '')}`).join('\n'),
      });
    });
    if (!moments.length) return;
    out.push({
      id: `col-${i}`,
      heading: heading || undefined,
      moments,
      ...(spokenBeatsFrom(row.spokenBeats) ? { spokenBeats: spokenBeatsFrom(row.spokenBeats) } : {}),
    });
  });
  return out;
}

/** KPI / example card arrays from single-block generation → one section per card. */
function cardsToSections(cards: unknown[]): TutorReadSection[] {
  const out: TutorReadSection[] = [];
  cards.forEach((item, i) => {
    if (typeof item === 'string' && item.trim()) {
      out.push({
        id: `card-${i}`,
        moments: [{ kind: 'point', text: item.trim() }],
      });
      return;
    }
    const row = asRecord(item);
    const sayThis = str(row.say_this) || str(row.sayThis);
    const notThis = str(row.not_this) || str(row.notThis);
    if (sayThis || notThis) {
      const goodBad = sayThis
        ? { good: sayThis, ...(notThis ? { bad: notThis } : {}) }
        : undefined;
      out.push({
        id: `card-${i}`,
        moments: sayThis
          ? [{ kind: 'quote', label: 'Say this:', text: sayThis }]
          : [],
        ...(goodBad ? { goodBad } : {}),
      });
      return;
    }

    const topic = str(row.topic);
    const prospectQuestion = str(row.prospectQuestion);
    const goodResp = str(row.goodResponse) || str(row.good_response);
    const badResp = str(row.badResponse) || str(row.bad_response);
    if (topic || prospectQuestion || goodResp || badResp) {
      const moments: StandardReadMoment[] = [];
      if (prospectQuestion || topic) {
        moments.push({
          kind: 'point',
          label: topic || 'Prospect asks:',
          text: prospectQuestion || topic,
        });
      }
      const goodBad = goodResp
        ? { good: goodResp, ...(badResp ? { bad: badResp } : {}) }
        : undefined;
      out.push({
        id: `card-${i}`,
        heading: topic || undefined,
        moments,
        ...(goodBad ? { goodBad } : {}),
      });
      return;
    }

    const heading =
      str(row.heading) || str(row.title) || str(row.label) || str(row.name);
    const body =
      str(row.body) ||
      str(row.text) ||
      str(row.copy) ||
      (typeof row.content === 'string' ? str(row.content) : '');
    if (!body) return;

    const hint = `${heading} ${str(row.type)}`.toLowerCase();
    let kind: StandardReadMoment['kind'] = 'point';
    if (/\bweak\b|\bbad\b|\bavoid\b|\bnot this\b|\bineffective\b/.test(hint)) {
      kind = 'avoid';
    } else if (/\bstrong\b|\bgood\b|\bsay this\b|\beffective\b/.test(hint)) {
      kind = 'quote';
    }

    out.push({
      id: `card-${i}`,
      heading: heading || undefined,
      moments: [
        {
          kind,
          ...(kind === 'quote'
            ? { label: 'Say this:' }
            : kind === 'avoid'
              ? { label: 'Not this:' }
              : heading
                ? { label: heading }
                : {}),
          text: body,
        },
      ],
    });
  });
  return out;
}

/**
 * Map 4-Anchor `blocks[]` into blog teaching + example pages.
 * Keeps Hook / Core / steps / Steal-this on one article page when under budget.
 */
function blocksToSections(blocks: unknown[]): TutorReadSection[] {
  const teaching: StandardReadMoment[] = [];
  let goodBad: TutorReadSection['goodBad'] | undefined;

  blocks.forEach((item, i) => {
    const row = asRecord(item);
    const type = str(row.type).toLowerCase();

    if (type === 'paragraph') {
      const content = str(row.content);
      if (!content) return;
      teaching.push({
        kind: 'point',
        ...(i === 0 ? { label: 'Why this matters' } : { label: 'The idea' }),
        text: content,
      });
      return;
    }

    if (type === 'steps') {
      const steps = asList(row.steps)
        .map((s) => str(s))
        .filter(Boolean);
      if (!steps.length) return;
      teaching.push({
        kind: 'point',
        label: 'Key points',
        text: steps.map((s) => `• ${s.replace(/^\s*[•*-]\s+/, '')}`).join('\n'),
      });
      return;
    }

    if (type === 'rule') {
      const content = str(row.content);
      if (!content) return;
      teaching.push({
        kind: 'point',
        label: str(row.ruleLabel) || 'Steal this',
        text: content,
      });
      return;
    }

    if (type === 'example_pair') {
      const good = str(row.good);
      const bad = str(row.bad);
      if (good || bad) {
        goodBad = {
          good: good || '',
          ...(bad ? { bad } : {}),
        };
      }
    }
  });

  const out: TutorReadSection[] = [];
  if (teaching.length) {
    out.push({
      id: 'blocks-teach',
      heading: undefined,
      moments: teaching,
    });
  }
  if (goodBad?.good?.trim() || goodBad?.bad?.trim()) {
    out.push({
      id: 'blocks-example',
      heading: 'Example',
      moments: [],
      goodBad,
    });
  }
  return out;
}

export function resolveTutorBlockTitle(
  payload: StandardReadPayload,
  rawContent: Record<string, unknown>,
  blockTitle?: string | null,
): string {
  const raw = digRoot(rawContent);
  const fromContent =
    str(payload.title) ||
    str(raw.title) ||
    str(raw.screenTitle) ||
    str(raw.screen_title) ||
    str(raw.lesson_title) ||
    str(raw.topic);
  const fromDb = str(blockTitle);
  if ((!fromContent || fromContent === 'Read') && fromDb && fromDb !== 'Read') {
    return fromDb;
  }
  return fromContent || fromDb || 'Read';
}

/**
 * One page per section. Falls back to a single page of normalized moments
 * when the block has no section list (e.g. placeholder).
 */
export function resolveTutorReadSections(
  payload: StandardReadPayload,
  rawContent: Record<string, unknown>,
  blockTitle?: string | null,
): { blockTitle: string; sections: TutorReadSection[] } {
  const title = resolveTutorBlockTitle(payload, rawContent, blockTitle);
  const raw = digRoot(rawContent);

  // Already expanded into a single-lesson screen by expandReadBlocksIntoLessons.
  if (raw.__tutorLessonLocked === true && Array.isArray(raw.__tutorLessonSections)) {
    const locked = (raw.__tutorLessonSections as TutorReadSection[]).filter(
      (s) => s && typeof s === 'object' && Array.isArray(s.moments),
    );
    if (locked.length) {
      console.log('[hatch-generate] resolveTutorReadSections → locked sections', {
        sectionCount: locked.length,
        title,
      });
      return {
        blockTitle:
          title && title !== 'Read' ? title : str(blockTitle) || title || 'Read',
        sections: withPreExampleCheckpoints(
          locked.map((s) => ({
            ...s,
            moments: sanitizeReadMoments(s.moments ?? []),
          })),
          { blockTitle: title },
        ),
      };
    }
  }

  const blockGb = extractGoodBad(raw);

  let sections: TutorReadSection[] = [];
  let path = 'none';

  // 4-Anchor `blocks[]` → one blog teaching page + example page (preferred).
  if (asList(raw.blocks).length) {
    path = 'blocks';
    sections = blocksToSections(asList(raw.blocks));
  } else if (asList(raw.sections).length) {
    path = 'sections';
    sections = listToSections(asList(raw.sections), 'sec');
  } else if (asList(raw.reading_sections).length) {
    path = 'reading_sections';
    sections = listToSections(asList(raw.reading_sections), 'rsec');
  } else if (asList(raw.lesson_content).length) {
    path = 'lesson_content';
    sections = listToSections(asList(raw.lesson_content), 'lesson');
  } else if (asList(raw.body).length) {
    path = 'body';
    sections = listToSections(asList(raw.body), 'body');
  } else if (asList(raw.key_points).length) {
    path = 'key_points';
    sections = listToSections(asList(raw.key_points), 'kp');
  } else if (asList(raw.content).length) {
    path = 'content';
    sections = listToSections(asList(raw.content), 'content');
  } else if (asList(raw.columns).length) {
    path = 'columns';
    sections = columnsToSections(asList(raw.columns));
  } else if (asList(raw.cards).length) {
    path = 'cards';
    // Example / KPI card payloads from single-block generation.
    sections = cardsToSections(asList(raw.cards));
  } else {
    // Generator often returns a single prose field: { text } / { body } / { copy }.
    const prose =
      str(raw.text) ||
      (typeof raw.body === 'string' ? str(raw.body) : '') ||
      str(raw.copy) ||
      str(raw.message) ||
      (typeof raw.content === 'string' ? str(raw.content) : '');
    if (prose) {
      path = 'prose';
      sections = [
        {
          id: 'prose',
          moments: [{ kind: 'point', text: prose }],
        },
      ];
    }
  }

  console.log('[hatch-generate] resolveTutorReadSections', {
    title,
    path,
    rawKeys: Object.keys(raw),
    sectionCountBeforeFallback: sections.length,
    columnCount: asList(raw.columns).length,
    firstColumn:
      asList(raw.columns)[0] && typeof asList(raw.columns)[0] === 'object'
        ? asList(raw.columns)[0]
        : null,
    cardCount: asList(raw.cards).length,
    hasTopLevelText: Boolean(str(raw.text)),
    hasTopLevelBody: typeof raw.body === 'string' && Boolean(str(raw.body)),
    momentCountFromPayload: payload.moments?.length ?? 0,
  });

  // Tips-only shapes → one section per tip group, or one combined page.
  if (!sections.length && asList(raw.tips).length) {
    const tips = asList(raw.tips)
      .map((t) => str(t))
      .filter(Boolean)
      .map((text) => ({ kind: 'point' as const, label: 'Tip', text }));
    sections = [{ id: 'tips', heading: 'Tips', moments: tips }];
  }

  const topBeats = spokenBeatsFrom(raw.spokenBeats);

  if (!sections.length) {
    const moments = payload.moments.filter(
      (m) => m.text.trim() && m.text.trim() !== PENDING_TEXT,
    );
    if (moments.length) {
      sections = [
        {
          id: 'all',
          moments,
          ...(topBeats ? { spokenBeats: topBeats } : {}),
        },
      ];
    } else if (str(raw.topic)) {
      sections = [
        {
          id: 'topic',
          moments: [
            {
              kind: 'point',
              text: 'Lesson content is being prepared.',
            },
          ],
        },
      ];
    } else {
      sections = [
        {
          id: 'empty',
          moments: [{ kind: 'point', text: PENDING_TEXT }],
        },
      ];
    }
  } else if (topBeats) {
    // Block-level beats belong to the first section only. Stamping them onto
    // every section made later pages narrate off-screen content (e.g. an
    // "avoid this" line while the learner is still on an earlier teaching page).
    const firstMissing = sections.findIndex((s) => !s.spokenBeats?.length);
    if (firstMissing >= 0) {
      sections = sections.map((s, i) =>
        i === firstMissing ? { ...s, spokenBeats: topBeats } : s,
      );
    }
  }

  const resolvedTitle =
    title && title !== 'Read'
      ? title
      : str(blockTitle) || title || 'Read';

  // Block-level good/bad → attach to the best-matching section (word overlap with
  // the good line), else the last section. Avoids hardcoding section titles while
  // still landing cost pairs on cost sections, etc.
  if (blockGb && sections.length) {
    const targetIdx = bestSectionIndexForPair(sections, blockGb.good);
    const target = sections[targetIdx];
    if (!target.goodBad) {
      const blockTopic = topicFromBlockTitle(resolvedTitle);
      sections[targetIdx] = {
        ...target,
        goodBad: blockGb,
        ...(blockTopic
          ? {
              preExampleContext: {
                ...(target.preExampleContext ?? {}),
                topic: target.preExampleContext?.topic ?? blockTopic,
              },
            }
          : {}),
      };
    }
  }

  const paginated = withPreExampleCheckpoints(
    paginateTutorSections(sections).map((s) => ({
      ...s,
      moments: sanitizeReadMoments(s.moments),
    })),
    { blockTitle: resolvedTitle },
  );

  console.log('[hatch-generate] resolveTutorReadSections → final', {
    resolvedTitle,
    path,
    finalSectionCount: paginated.length,
    momentPreviews: paginated.flatMap((s) =>
      (s.moments ?? []).map((m) => (m.text || '').slice(0, 60)),
    ),
  });

  return {
    blockTitle: resolvedTitle,
    sections: paginated,
  };
}

/**
 * Soft visual cap for one Continue-step teaching page (blog-style micro-article).
 * Long CMS bodies split here so a wall of text is not one screen.
 */
const MAX_TEACHING_CHARS = 1400;

/**
 * Merge adjacent stub teaching pages until they reach this size
 * (even when headings differ), so Continue is not one sentence each.
 */
const MIN_TEACHING_CHARS = 520;

/**
 * One clean coach teach beat (narration). Used when slicing spoken lines
 * from an already-packed page — never as a reason to start a new screen.
 */
const MAX_NARRATABLE_CHARS = COACH_CLEAN_BEAT_MAX_LEN;

/**
 * Soft cap on spoken teach beats per page (open/close are separate).
 * Display packing uses MAX_TEACHING_CHARS only.
 */
const MAX_SPOKEN_TEACH_BEATS = 6;

/**
 * Pack teaching pages toward MAX_TEACHING_CHARS, then split oversized bodies.
 * Continue advances one packed page — not the whole CMS block.
 */
export function paginateTutorSections(sections: TutorReadSection[]): TutorReadSection[] {
  const merged = mergeShortTeachingSections(sections);
  return merged.flatMap((section) => splitOneTutorSection(section));
}

/**
 * Adjacent CMS sections are often tiny one-liners.
 * Merge consecutive teaching-only stubs under the visual budget so Continue
 * isn't one paragraph each. Different headings stay as moment labels.
 */
function mergeShortTeachingSections(
  sections: TutorReadSection[],
): TutorReadSection[] {
  const out: TutorReadSection[] = [];
  let bucket: TutorReadSection | null = null;

  const teachingPoints = (s: TutorReadSection) =>
    s.moments.filter((m) => m.kind === 'point' && m.text.trim());

  const isTeachOnly = (s: TutorReadSection) =>
    !s.goodBad?.good?.trim() &&
    !s.goodBad?.bad?.trim() &&
    !s.moments.some(
      (m) =>
        (m.kind === 'quote' || m.kind === 'avoid') && Boolean(m.text?.trim()),
    ) &&
    teachingPoints(s).length > 0;

  const pointsLen = (moments: StandardReadMoment[]) =>
    moments.reduce(
      (n, m) => n + m.text.length + (m.label?.length ?? 0) + 1,
      0,
    );

  const headingsCompatible = (a?: string, b?: string) => {
    const left = (a || '').trim().toLowerCase();
    const right = (b || '').trim().toLowerCase();
    if (!left || !right) return true;
    return left === right;
  };

  const labeledPoints = (
    section: TutorReadSection,
    points: StandardReadMoment[],
    keepHeadingAsLabel: boolean,
  ): StandardReadMoment[] =>
    points.map((p) => {
      if (p.label?.trim()) return { ...p };
      if (keepHeadingAsLabel && section.heading?.trim()) {
        return { ...p, label: section.heading };
      }
      return { ...p };
    });

  for (const section of sections) {
    if (!isTeachOnly(section)) {
      if (bucket) {
        out.push(bucket);
        bucket = null;
      }
      out.push(section);
      continue;
    }

    const points = teachingPoints(section);
    if (!bucket) {
      bucket = {
        ...section,
        moments: points.map((p) => ({ ...p })),
      };
      continue;
    }

    const incomingLen = pointsLen(points);
    const bucketLen = pointsLen(bucket.moments);
    const nextLen = bucketLen + incomingLen;
    const sameHeading = headingsCompatible(bucket.heading, section.heading);
    const shouldMergeStubs =
      nextLen <= MAX_TEACHING_CHARS &&
      (sameHeading ||
        bucketLen < MIN_TEACHING_CHARS ||
        incomingLen < MIN_TEACHING_CHARS);

    if (shouldMergeStubs) {
      bucket = {
        ...bucket,
        heading: bucket.heading || section.heading,
        moments: [
          ...bucket.moments,
          ...labeledPoints(section, points, !sameHeading),
        ],
        // Keep first section's beats; later stubs often repeat block closes.
        spokenBeats: bucket.spokenBeats || section.spokenBeats,
      };
    } else {
      out.push(bucket);
      bucket = {
        ...section,
        moments: points.map((p) => ({ ...p })),
      };
    }
  }
  if (bucket) out.push(bucket);
  return out.length ? out : sections;
}

function splitOneTutorSection(section: TutorReadSection): TutorReadSection[] {
  const points = section.moments.filter((m) => m.kind === 'point' && m.text.trim());
  const quotes = section.moments.filter((m) => m.kind === 'quote' && m.text.trim());
  const avoids = section.moments.filter((m) => m.kind === 'avoid' && m.text.trim());
  const teachContext = teachingContextFromSection(section);

  const rawExamplePages: TutorReadSection[] = [];

  if (section.goodBad?.good?.trim() || section.goodBad?.bad?.trim()) {
    rawExamplePages.push({
      id: `${section.id}-gb`,
      heading: exampleHeading(section.heading),
      moments: [],
      preExampleContext: teachContext,
      goodBad: {
        good: section.goodBad?.good?.trim() || '',
        ...(section.goodBad?.bad?.trim()
          ? { bad: section.goodBad.bad.trim() }
          : {}),
        ...(section.goodBad?.goodWhy?.trim()
          ? { goodWhy: section.goodBad.goodWhy.trim() }
          : {}),
        ...(section.goodBad?.badWhy?.trim()
          ? { badWhy: section.goodBad.badWhy.trim() }
          : {}),
      },
    });
  } else {
    const pairCount = Math.max(quotes.length, avoids.length);
    for (let i = 0; i < pairCount; i++) {
      const quote = quotes[i]?.text.trim() || '';
      const avoid = avoids[i]?.text.trim() || '';
      const goodWhy = quotes[i]?.caption?.trim() || '';
      const badWhy = avoids[i]?.caption?.trim() || '';
      if (!quote && !avoid) continue;
      if (quote && avoid) {
        rawExamplePages.push({
          id: `${section.id}-ex-${i}`,
          heading: exampleHeading(section.heading),
          moments: [],
          preExampleContext: teachContext,
          goodBad: {
            good: quote,
            bad: avoid,
            ...(goodWhy ? { goodWhy } : {}),
            ...(badWhy ? { badWhy } : {}),
          },
        });
      } else if (quote) {
        rawExamplePages.push({
          id: `${section.id}-ex-${i}`,
          heading: exampleHeading(section.heading),
          moments: [],
          preExampleContext: teachContext,
          goodBad: {
            good: quote,
            ...(goodWhy ? { goodWhy } : {}),
          },
        });
      } else {
        rawExamplePages.push({
          id: `${section.id}-ex-${i}`,
          heading: exampleHeading(section.heading),
          moments: [],
          preExampleContext: teachContext,
          goodBad: {
            good: '',
            bad: avoid,
            ...(badWhy ? { badWhy } : {}),
          },
        });
      }
    }
  }

  const examplePages = rawExamplePages.flatMap((page) =>
    paginateExampleForNarration(page),
  );

  const teachingChunks = chunkTeachingMoments(points);
  const needsSplit =
    teachingChunks.length > 1 ||
    examplePages.length > 0 ||
    (points[0]?.text.length ?? 0) > MAX_TEACHING_CHARS ||
    points.some((p) => !fitsCleanCoachBeat(p.text) && p.text.length > MAX_NARRATABLE_CHARS);

  if (!needsSplit) {
    const hasGb =
      Boolean(section.goodBad?.good?.trim()) ||
      Boolean(section.goodBad?.bad?.trim());
    if (hasGb) {
      const teachOnly: TutorReadSection = { ...section, goodBad: undefined };
      const hasTeach = teachOnly.moments.some((m) => m.text.trim());
      const exampleOnly: TutorReadSection = {
        id: `${section.id}-gb`,
        heading: exampleHeading(section.heading),
        moments: [],
        preExampleContext: teachContext,
        goodBad: {
          good: section.goodBad?.good?.trim() || '',
          ...(section.goodBad?.bad?.trim()
            ? { bad: section.goodBad!.bad!.trim() }
            : {}),
          ...(section.goodBad?.goodWhy?.trim()
            ? { goodWhy: section.goodBad!.goodWhy!.trim() }
            : {}),
          ...(section.goodBad?.badWhy?.trim()
            ? { badWhy: section.goodBad!.badWhy!.trim() }
            : {}),
        },
      };
      return hasTeach ? [teachOnly, exampleOnly] : [exampleOnly];
    }
    return [section];
  }

  if (!teachingChunks.length && !examplePages.length) {
    return [section];
  }

  const pages: TutorReadSection[] = [];

  // Bookends only on teaching pages — expandSpokenBeatsWithBody inserts the
  // visible chunk as middle beats so we don't re-speak the whole section.
  const teachingBookends =
    section.spokenBeats && section.spokenBeats.length >= 2
      ? [
          section.spokenBeats[0],
          section.spokenBeats[section.spokenBeats.length - 1],
        ]
      : undefined;

  teachingChunks.forEach((chunk, i) => {
    const bodyText = chunk.map((m) => m.text).join(' ');
    const open = teachingBookends?.[0] || "Let's lock in the key idea here.";
    const close = teachingBookends?.[1] || "Alright. Let's keep going.";
    // Speak what's on this page (char-packed). Soft-cap beats so TTS stays bounded.
    const teachLines = chunkNarratableText(bodyText, MAX_NARRATABLE_CHARS).slice(
      0,
      MAX_SPOKEN_TEACH_BEATS,
    );
    pages.push({
      id: `${section.id}-t-${i}`,
      heading: section.heading,
      moments: chunk,
      spokenBeats: buildScopedPageBeats({
        open: i === 0 ? open : "Let's keep going.",
        teach: teachLines,
        close,
      }),
    });
  });

  pages.push(...examplePages);
  return pages;
}

/**
 * Keep Say this + Not this on one Example page whenever both exist.
 * Older logic split long quotes onto one-sided pages (display bug) — narration
 * can still chunk beats without dropping the counterpart card.
 */
function paginateExampleForNarration(page: TutorReadSection): TutorReadSection[] {
  const good = page.goodBad?.good?.trim() || '';
  const bad = page.goodBad?.bad?.trim() || '';
  const goodWhy = page.goodBad?.goodWhy?.trim() || '';
  const badWhy = page.goodBad?.badWhy?.trim() || '';
  if (!good && !bad) return [page];

  const goodBad = {
    good,
    ...(bad ? { bad } : {}),
    ...(goodWhy ? { goodWhy } : {}),
    ...(badWhy ? { badWhy } : {}),
  };

  if (good && bad) {
    return [
      {
        ...page,
        goodBad,
        spokenBeats: buildExamplePageSpokenBeats({
          good,
          bad,
          goodWhy,
          badWhy,
          side: 'pair',
          stored: page.spokenBeats,
        }),
      },
    ];
  }

  // Single side in source (generation often omits the counterpart) — one card page.
  return [
    {
      ...page,
      goodBad: good ? goodBad : { good: '', bad, ...(badWhy ? { badWhy } : {}) },
      spokenBeats: buildExamplePageSpokenBeats({
        good: good || undefined,
        bad: bad || undefined,
        goodWhy: goodWhy || undefined,
        badWhy: badWhy || undefined,
        side: good ? 'good' : 'bad',
        stored: page.spokenBeats,
      }),
    },
  ];
}

function exampleHeading(base?: string): string {
  return base ? `${base} · Example` : 'Example';
}

/**
 * Pack teaching moments greedily under MAX_TEACHING_CHARS.
 * Do not open a new page for beat-count — only when the char budget is full
 * or a single unit itself exceeds the budget (then splitLongText).
 */
function chunkTeachingMoments(
  points: StandardReadMoment[],
): StandardReadMoment[][] {
  if (!points.length) return [];

  // Several tips/paragraphs → pack by char budget (keep moment boundaries).
  if (
    points.length > 1 &&
    points.every((p) => p.text.length <= MAX_TEACHING_CHARS)
  ) {
    return packMoments(points, MAX_TEACHING_CHARS);
  }

  // One (or oversized) body → split only when over the visual budget.
  const chunks: StandardReadMoment[][] = [];
  for (const point of points) {
    const parts = splitLongText(point.text);
    parts.forEach((part) => {
      chunks.push([
        {
          ...point,
          text: part,
          label: point.label,
        },
      ]);
    });
  }
  return chunks;
}

function packMoments(
  points: StandardReadMoment[],
  maxLen: number,
): StandardReadMoment[][] {
  const chunks: StandardReadMoment[][] = [];
  let bucket: StandardReadMoment[] = [];
  let len = 0;
  for (const point of points) {
    const add = point.text.length + (point.label?.length ?? 0);
    if (bucket.length && len + add + 1 > maxLen) {
      chunks.push(bucket);
      bucket = [point];
      len = add;
    } else {
      bucket.push(point);
      len += add + (bucket.length > 1 ? 1 : 0);
    }
  }
  if (bucket.length) chunks.push(bucket);
  return chunks;
}

function splitLongText(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= MAX_TEACHING_CHARS) return [trimmed];

  const paragraphs = trimmed
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length > 1) {
    return packStrings(paragraphs, MAX_TEACHING_CHARS);
  }

  const sentences = trimmed
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“‘])/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length > 1) {
    return packStrings(sentences, MAX_TEACHING_CHARS);
  }

  const out: string[] = [];
  let rest = trimmed;
  while (rest.length > MAX_TEACHING_CHARS) {
    let cut = rest.lastIndexOf(' ', MAX_TEACHING_CHARS);
    if (cut < MAX_TEACHING_CHARS * 0.5) cut = MAX_TEACHING_CHARS;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

function packStrings(parts: string[], maxLen: number): string[] {
  const buckets: string[] = [];
  let current = '';
  for (const part of parts) {
    if (!current) {
      if (part.length > maxLen) {
        buckets.push(...splitLongText(part));
      } else {
        current = part;
      }
      continue;
    }
    const joined = `${current}\n\n${part}`;
    if (joined.length <= maxLen) {
      current = joined;
    } else {
      buckets.push(current);
      if (part.length > maxLen) {
        buckets.push(...splitLongText(part));
        current = '';
      } else {
        current = part;
      }
    }
  }
  if (current) buckets.push(current);
  return buckets;
}

function bestSectionIndexForPair(
  sections: TutorReadSection[],
  goodText: string,
): number {
  const words = goodText
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 4);
  const lastIdx = sections.length - 1;
  const scores = sections.map((s) => {
    if (s.goodBad) return -1;
    const body = s.moments.map((m) => m.text).join(' ').toLowerCase();
    return words.reduce((n, w) => n + (body.includes(w) ? 1 : 0), 0);
  });

  let bestIdx = lastIdx;
  let bestScore = scores[lastIdx] ?? 0;
  scores.forEach((score, i) => {
    if (score < 0) return;
    // Prefer later on ties; only beat the default last section with a clear margin
    // so weakly-overlapping tip pages don't steal block-level pairs (e.g. common's
    // peer-to-peer example belongs on Impact, not an earlier tip that shares
    // "SalesNest" / "objections").
    if (score > bestScore || (score === bestScore && i > bestIdx)) {
      bestScore = score;
      bestIdx = i;
    }
  });

  const lastScore = Math.max(0, scores[lastIdx] ?? 0);
  if (bestIdx !== lastIdx && bestScore < lastScore + 3) {
    return lastIdx;
  }
  return bestIdx;
}
