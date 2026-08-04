/**
 * Split raw read-block JSON into paginated sections for TutorReadShell.
 * Content-driven good/bad detection; block-level pairs attach to the last section.
 */

import type { StandardReadMoment, StandardReadPayload } from '../standardReadTypes';
import { PENDING_TEXT } from '../normalizeReadPayload';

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
  const text =
    str(row.body) ||
    str(row.section_body) ||
    str(row.text) ||
    str(row.content);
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
    // Top-level beats (from generation) fill any section missing its own.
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

  return { blockTitle: resolvedTitle, sections };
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
