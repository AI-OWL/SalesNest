/**
 * Split raw read-block JSON into paginated sections for TutorReadShell.
 * Content-driven good/bad detection; block-level pairs attach to the last section.
 */

import type { StandardReadMoment, StandardReadPayload } from '../standardReadTypes';
import { PENDING_TEXT } from '../normalizeReadPayload';
import { sanitizeReadMoments } from '../sanitizeReadCaptions';

export type TutorReadSection = {
  id: string;
  heading?: string;
  moments: StandardReadMoment[];
  /** Detected Say this / Not this for this section (content-driven). */
  goodBad?: { good: string; bad?: string };
  /** Coach spoken beats attached at generation (verbatim body + bookends). */
  spokenBeats?: string[];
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
  const nested = asRecord(current.payload);
  if (Object.keys(nested).length) current = { ...current, ...nested };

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
  const text =
    str(row.body) ||
    str(row.section_body) ||
    str(row.text) ||
    str(row.content) ||
    (items.length ? items.join(' ') : '');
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
      moments: [{ ...moment, label: undefined }],
      ...(localGb ? { goodBad: localGb } : {}),
      ...(spokenBeats ? { spokenBeats } : {}),
    });
  });
  return out;
}

export function resolveTutorBlockTitle(
  payload: StandardReadPayload,
  rawContent: Record<string, unknown>,
  blockTitle?: string | null,
): string {
  const raw = digRoot(rawContent);
  return (
    str(payload.title) ||
    str(raw.title) ||
    str(raw.screenTitle) ||
    str(raw.screen_title) ||
    str(raw.lesson_title) ||
    str(raw.topic) ||
    str(blockTitle) ||
    'Read'
  );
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
      return {
        blockTitle:
          title && title !== 'Read' ? title : str(blockTitle) || title || 'Read',
        sections: locked,
      };
    }
  }

  const blockGb = extractGoodBad(raw);

  let sections: TutorReadSection[] = [];

  if (asList(raw.sections).length) {
    sections = listToSections(asList(raw.sections), 'sec');
  } else if (asList(raw.reading_sections).length) {
    sections = listToSections(asList(raw.reading_sections), 'rsec');
  } else if (asList(raw.lesson_content).length) {
    sections = listToSections(asList(raw.lesson_content), 'lesson');
  } else if (asList(raw.body).length) {
    sections = listToSections(asList(raw.body), 'body');
  } else if (asList(raw.key_points).length) {
    sections = listToSections(asList(raw.key_points), 'kp');
  } else if (asList(raw.content).length) {
    sections = listToSections(asList(raw.content), 'content');
  }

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
    // Attach block-level beats to every section that still lacks them (includes
    // example pages created before pagination stamps its own framing).
    sections = sections.map((s) =>
      s.spokenBeats?.length ? s : { ...s, spokenBeats: topBeats },
    );
  }

  // Block-level good/bad → attach to the best-matching section (word overlap with
  // the good line), else the last section. Avoids hardcoding section titles while
  // still landing cost pairs on cost sections, etc.
  if (blockGb && sections.length) {
    const targetIdx = bestSectionIndexForPair(sections, blockGb.good);
    const target = sections[targetIdx];
    if (!target.goodBad) {
      sections[targetIdx] = { ...target, goodBad: blockGb };
    }
  }

  const resolvedTitle =
    title && title !== 'Read'
      ? title
      : str(blockTitle) || title || 'Read';

  return {
    blockTitle: resolvedTitle,
    sections: paginateTutorSections(sections).map((s) => ({
      ...s,
      moments: sanitizeReadMoments(s.moments),
    })),
  };
}

/** Soft cap: one solid paragraph per Continue-step (not a 2–4 line stub). */
const MAX_TEACHING_CHARS = 900;

/**
 * Turn long sections into short pages:
 * - teaching body chunks (by paragraph / sentence)
 * - Say this / Not this on its own page after teaching
 * - quote/avoid moments become example pages
 */
export function paginateTutorSections(sections: TutorReadSection[]): TutorReadSection[] {
  const out: TutorReadSection[] = [];
  for (const section of sections) {
    out.push(...splitOneTutorSection(section));
  }
  return out.length ? out : sections;
}

function splitOneTutorSection(section: TutorReadSection): TutorReadSection[] {
  const points = section.moments.filter((m) => m.kind === 'point' && m.text.trim());
  const quotes = section.moments.filter((m) => m.kind === 'quote' && m.text.trim());
  const avoids = section.moments.filter((m) => m.kind === 'avoid' && m.text.trim());

  const examplePages: TutorReadSection[] = [];

  if (section.goodBad?.good?.trim()) {
    examplePages.push({
      id: `${section.id}-gb`,
      heading: exampleHeading(section.heading),
      moments: [],
      goodBad: section.goodBad,
    });
  } else {
    const pairCount = Math.max(quotes.length, avoids.length);
    for (let i = 0; i < pairCount; i++) {
      const quote = quotes[i]?.text.trim() || '';
      const avoid = avoids[i]?.text.trim() || '';
      if (!quote && !avoid) continue;
      if (quote && avoid) {
        examplePages.push({
          id: `${section.id}-ex-${i}`,
          heading: exampleHeading(section.heading),
          moments: [],
          goodBad: { good: quote, bad: avoid },
        });
      } else if (quote) {
        examplePages.push({
          id: `${section.id}-ex-${i}`,
          heading: exampleHeading(section.heading),
          moments: [],
          goodBad: { good: quote },
        });
      } else {
        examplePages.push({
          id: `${section.id}-ex-${i}`,
          heading: exampleHeading(section.heading),
          moments: [{ kind: 'avoid', label: 'Not this', text: avoid }],
        });
      }
    }
  }

  const teachingChunks = chunkTeachingMoments(points);
  const needsSplit =
    teachingChunks.length > 1 ||
    examplePages.length > 0 ||
    (points[0]?.text.length ?? 0) > MAX_TEACHING_CHARS;

  if (!needsSplit) {
    // Keep original section shape (including goodBad if present but empty moments path).
    return [section];
  }

  if (!teachingChunks.length && !examplePages.length) {
    return [section];
  }

  const pages: TutorReadSection[] = [];

  teachingChunks.forEach((chunk, i) => {
    pages.push({
      id: `${section.id}-t-${i}`,
      heading: section.heading,
      moments: chunk,
      // Keep coach voice on every teaching page (not only the first).
      ...(section.spokenBeats?.length
        ? { spokenBeats: section.spokenBeats }
        : {}),
    });
  });

  // Example / Say-this-Not-this pages need their own coach framing so we never
  // fall back to the legacy TutorChat avatar.
  const exampleBeats =
    section.spokenBeats && section.spokenBeats.length >= 2
      ? [
          'Now take a look at how this plays out.',
          section.spokenBeats[section.spokenBeats.length - 1] ||
            'Compare what works with what to avoid.',
        ]
      : [
          'Now take a look at how this plays out.',
          'Compare what works with what to avoid.',
        ];

  const stampedExamples = examplePages.map((ex) => ({
    ...ex,
    spokenBeats: exampleBeats,
  }));

  pages.push(...stampedExamples);
  return pages;
}

function exampleHeading(base?: string): string {
  return base ? `${base} · Example` : 'Example';
}

function chunkTeachingMoments(
  points: StandardReadMoment[],
): StandardReadMoment[][] {
  if (!points.length) return [];

  // Several short tips → pack a few per page under the char budget.
  if (
    points.length > 1 &&
    points.every((p) => p.text.length <= MAX_TEACHING_CHARS)
  ) {
    return packMoments(points, MAX_TEACHING_CHARS);
  }

  const chunks: StandardReadMoment[][] = [];
  for (const point of points) {
    const parts = splitLongText(point.text);
    parts.forEach((part, i) => {
      chunks.push([
        {
          ...point,
          text: part,
          label: i === 0 ? point.label : undefined,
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
    if (bucket.length && len + add > maxLen) {
      chunks.push(bucket);
      bucket = [point];
      len = add;
    } else {
      bucket.push(point);
      len += add;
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
