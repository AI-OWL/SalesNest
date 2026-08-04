/**
 * Detect spokenBeats on generated read-block content (new courses).
 * Presence of beats is the local gate for the coach player UX.
 */

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function cleanBeats(value: unknown): string[] {
  return asList(value)
    .map((b) => (typeof b === 'string' ? b.trim() : ''))
    .filter(Boolean);
}

export function contentHasSpokenBeats(raw: Record<string, unknown> | null | undefined): boolean {
  if (!raw || typeof raw !== 'object') return false;

  const top = cleanBeats(raw.spokenBeats);
  if (top.length >= 2) return true;

  const roots = [raw, asRecord(raw.payload), asRecord(raw.content), asRecord(raw.screen)];
  for (const root of roots) {
    if (cleanBeats(root.spokenBeats).length >= 2) return true;
    for (const key of ['sections', 'reading_sections', 'lesson_content', 'content'] as const) {
      for (const item of asList(root[key])) {
        if (cleanBeats(asRecord(item).spokenBeats).length >= 2) return true;
      }
    }
  }
  return false;
}

export function normalizeSpokenBeats(value: unknown): string[] {
  return cleanBeats(value);
}

/** First narratable beats from a raw screen payload (for cross-screen prefetch). */
export function peekSpokenBeatsFromPayload(
  raw: Record<string, unknown> | null | undefined,
): string[] {
  if (!raw || typeof raw !== 'object') return [];
  const top = cleanBeats(raw.spokenBeats);
  if (top.length) return top;
  for (const key of ['sections', 'reading_sections', 'lesson_content'] as const) {
    for (const item of asList(raw[key])) {
      const beats = cleanBeats(asRecord(item).spokenBeats);
      if (beats.length) return beats;
    }
  }
  return [];
}

/** Soft max length for a single coach beat (keeps bubble + TTS chunks short). */
export const COACH_BEAT_MAX_LEN = 110;

/** Split on-screen body into coach middle beats (mirrors backend). */
export function splitBodyIntoSentences(body: string): string[] {
  let text = (body || '').trim();
  if (!text) return [];
  text = text.replace(/[ \t]+/g, ' ').replace(/\n+/g, ' ').trim();
  text = text.replace(/^#{1,6}\s+/, '');
  text = text.replace(/\s+#{1,6}\s+/g, '. ');
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Break a long line on comma / dash / conjunction when sentence split wasn't enough. */
function splitLongClause(text: string, maxLen: number): string[] {
  const t = text.trim();
  if (t.length <= maxLen) return [t];

  const tryCuts: { at: number; sep: number }[] = [];
  for (const sep of [' — ', ' - ', '; ', ', ', ' and ', ' ']) {
    const at = t.lastIndexOf(sep, maxLen);
    if (at >= 36) tryCuts.push({ at, sep: sep.length });
  }
  tryCuts.sort((a, b) => b.at - a.at);
  const cut = tryCuts[0];
  if (!cut) {
    return [t.slice(0, maxLen).trim()];
  }
  const head = t.slice(0, cut.at).trim();
  const tail = t.slice(cut.at + cut.sep).trim();
  if (!head) return splitLongClause(tail, maxLen);
  if (!tail) return [head];
  const headOut =
    /[.!?]$/.test(head) || cut.sep === 2 /* ", " */
      ? head
      : `${head}.`;
  return [headOut, ...splitLongClause(tail, maxLen)];
}

/** Ensure each beat is a short coach-texting line. */
export function compactCoachBeats(
  beats: string[],
  maxLen: number = COACH_BEAT_MAX_LEN,
): string[] {
  const out: string[] = [];
  for (const raw of beats) {
    const t = raw.trim();
    if (!t) continue;
    if (t.length <= maxLen) {
      out.push(t);
      continue;
    }
    const sentences = splitBodyIntoSentences(t);
    if (sentences.length > 1) {
      for (const s of sentences) {
        out.push(...compactCoachBeats([s], maxLen));
      }
      continue;
    }
    out.push(...splitLongClause(t, maxLen));
  }
  return out.filter(Boolean);
}

/**
 * Repair bookend-only spokenBeats (opening + closing, no body) by inserting
 * 1–2 verbatim highlight sentences — same contract as generation (not the full body).
 */
export function expandSpokenBeatsWithBody(
  beats: string[],
  bodyText: string,
): string[] {
  const cleaned = normalizeSpokenBeats(beats);
  const middle = splitBodyIntoSentences(bodyText);
  if (!middle.length) return compactCoachBeats(cleaned);
  if (!cleaned.length) return compactCoachBeats(pickTeachHighlights(middle));

  const hay = cleaned.join('\n').toLowerCase();
  const covered = middle.filter((m) => {
    const tip = m.slice(0, Math.min(48, m.length)).toLowerCase();
    return tip.length >= 12 && hay.includes(tip);
  }).length;
  if (covered >= 1 || cleaned.length >= 3) {
    return compactCoachBeats(cleaned);
  }

  const opening = cleaned[0];
  const closing = cleaned.length > 1 ? cleaned[cleaned.length - 1] : '';
  const highlights = pickTeachHighlights(middle);
  const out = [opening, ...highlights];
  if (closing && closing !== opening) out.push(closing);
  return compactCoachBeats(out.filter(Boolean));
}

/** Prefer 1–2 meaty body sentences as coach teach highlights. */
export function pickTeachHighlights(sentences: string[], max = 2): string[] {
  const scored = sentences
    .map((s) => s.trim())
    .filter((t) => t.length >= 48 && t.length <= 220)
    .map((t) => {
      let score = t.length;
      const low = t.toLowerCase();
      if (/(help|so that|outcome|because|when you)/.test(low)) score += 40;
      return { t, score };
    })
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, max).map((x) => x.t);
}

/** Reserved left column width for floating coach (closed panel). */
export const COACH_LANE_WIDTH = 380;
