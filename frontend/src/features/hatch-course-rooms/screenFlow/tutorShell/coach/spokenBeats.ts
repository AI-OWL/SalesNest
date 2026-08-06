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

/** Soft max for bubble display / preferred short coach lines. */
export const COACH_BEAT_MAX_LEN = 110;

/**
 * Max length for one clean teach beat spoken in full (no mid-sentence chop).
 * Matches pickTeachHighlights upper bound — longer units must be paginated.
 */
export const COACH_CLEAN_BEAT_MAX_LEN = 220;

/** Split on-screen body into coach middle beats (mirrors backend). */
export function splitBodyIntoSentences(body: string): string[] {
  let text = (body || '').trim();
  if (!text) return [];
  text = text.replace(/[ \t]+/g, ' ').replace(/\n+/g, ' ').trim();
  text = text.replace(/^#{1,6}\s+/, '');
  text = text.replace(/\s+#{1,6}\s+/g, '. ');
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“‘'])/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function fitsCleanCoachBeat(
  text: string,
  maxLen: number = COACH_CLEAN_BEAT_MAX_LEN,
): boolean {
  const t = (text || '').trim();
  return t.length > 0 && t.length <= maxLen;
}

/**
 * Pack narratable text into page/beat-sized chunks without mid-sentence scraps.
 * Oversized single sentences stay intact (lint flags them) — pagination must
 * split those earlier when possible.
 */
export function chunkNarratableText(
  text: string,
  maxLen: number = COACH_CLEAN_BEAT_MAX_LEN,
): string[] {
  const trimmed = (text || '').trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxLen) return [trimmed];

  const sentences = splitBodyIntoSentences(trimmed);
  if (sentences.length <= 1) return [trimmed];

  const buckets: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if (!current) {
      if (sentence.length > maxLen) {
        buckets.push(sentence);
        current = '';
      } else {
        current = sentence;
      }
      continue;
    }
    const joined = `${current} ${sentence}`;
    if (joined.length <= maxLen) {
      current = joined;
    } else {
      buckets.push(current);
      if (sentence.length > maxLen) {
        buckets.push(sentence);
        current = '';
      } else {
        current = sentence;
      }
    }
  }
  if (current) buckets.push(current);
  return buckets;
}

/**
 * Ensure each beat is a clean spoken line.
 * - Prefer whole sentences under maxLen
 * - Never mid-clause chop (that produced "and." scraps on Example pages)
 * - Oversized single sentences stay whole and are lint-flagged upstream
 */
export function compactCoachBeats(
  beats: string[],
  maxLen: number = COACH_CLEAN_BEAT_MAX_LEN,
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
      out.push(...chunkNarratableText(t, maxLen));
      continue;
    }
    // Single oversize sentence — keep intact; do not fabricate mid-sentence beats.
    out.push(t);
  }
  return out.filter(Boolean);
}

/** Beats that still exceed the clean limit after compaction/pagination. */
export function lintOverlongCoachBeats(
  beats: string[],
  maxLen: number = COACH_CLEAN_BEAT_MAX_LEN,
): Array<{ index: number; length: number; preview: string }> {
  return normalizeSpokenBeats(beats)
    .map((text, index) => ({
      index,
      length: text.length,
      preview: text.slice(0, 48),
    }))
    .filter((row) => row.length > maxLen);
}

export function warnOverlongCoachBeats(
  beats: string[],
  context: string,
  maxLen: number = COACH_CLEAN_BEAT_MAX_LEN,
): void {
  if (typeof console === 'undefined') return;
  const over = lintOverlongCoachBeats(beats, maxLen);
  if (!over.length) return;
  console.warn('[coach-tts] overlong_beats', {
    context,
    maxLen,
    count: over.length,
    beats: over,
  });
}

/** True when `beat` looks like it narrates something in `bodySentences`. */
function beatGroundedInBody(beat: string, bodySentences: string[]): boolean {
  const tip = beat.trim().slice(0, Math.min(40, beat.trim().length)).toLowerCase();
  if (tip.length < 12) return false;
  const hay = bodySentences.join('\n').toLowerCase();
  if (hay.includes(tip)) return true;
  // Also accept when a body sentence tip appears inside the beat (paraphrase-ish).
  return bodySentences.some((m) => {
    const bodyTip = m.slice(0, Math.min(40, m.length)).toLowerCase();
    return bodyTip.length >= 12 && beat.toLowerCase().includes(bodyTip);
  });
}

/**
 * Repair spokenBeats so the coach only narrates what's on this page.
 * - Bookend-only → insert 1–2 verbatim body highlights.
 * - Rich stored threads that include off-screen lines (other sections / examples)
 *   → keep open/close + only middle beats grounded in the visible body.
 * - No grounded middle → rebuild from bookends + on-screen highlights.
 * Never mid-clause chops — oversize units must be paginated first.
 */
export function expandSpokenBeatsWithBody(
  beats: string[],
  bodyText: string,
): string[] {
  const cleaned = normalizeSpokenBeats(beats);
  const middle = splitBodyIntoSentences(bodyText);
  if (!middle.length) return compactCoachBeats(cleaned);
  if (!cleaned.length) return compactCoachBeats(pickTeachHighlights(middle));

  const opening = cleaned[0];
  const closing = cleaned.length > 1 ? cleaned[cleaned.length - 1] : '';
  const storedMiddle =
    cleaned.length >= 3 ? cleaned.slice(1, -1) : cleaned.length === 2 ? [] : cleaned.slice(1);

  const groundedMiddle = storedMiddle.filter((b) => beatGroundedInBody(b, middle));
  if (groundedMiddle.length) {
    const out = [opening, ...groundedMiddle];
    if (closing && closing !== opening) out.push(closing);
    return compactCoachBeats(out.filter(Boolean));
  }

  const highlights = pickTeachHighlights(middle);
  // If highlights are empty because every sentence is oversize, speak the
  // visible body chunks (already paginated) rather than dropping narration.
  const teach =
    highlights.length > 0
      ? highlights
      : chunkNarratableText(bodyText).slice(0, 2);
  const out = [opening, ...teach];
  if (closing && closing !== opening) out.push(closing);
  return compactCoachBeats(out.filter(Boolean));
}

/**
 * Build open + teach(+teach) + close for one paginated page.
 * Teach lines are spoken in full when they fit a clean beat.
 * `open` may be one line or a short framing pair.
 */
export function buildScopedPageBeats(opts: {
  open: string | string[];
  teach: string[];
  close: string;
}): string[] {
  const openLines = (Array.isArray(opts.open) ? opts.open : [opts.open])
    .map((s) => (s || '').trim())
    .filter(Boolean);
  const close = (opts.close || '').trim();
  const teach = opts.teach.map((t) => t.trim()).filter(Boolean);
  const beats = compactCoachBeats(
    [...openLines, ...teach, close].filter(Boolean),
  );
  if (beats.length >= 2) return beats;
  return [
    openLines[0] || "Let's look at this.",
    close || "Alright. Let's keep going.",
  ].filter(Boolean);
}

/** True when a beat looks like on-screen quote/body rather than coach framing. */
export function beatLooksLikeBody(beat: string, bodyLines: string[]): boolean {
  const tip = (beat || '').trim().slice(0, Math.min(36, (beat || '').trim().length)).toLowerCase();
  if (tip.length < 12) return false;
  return bodyLines.some((line) => {
    const body = (line || '').trim().toLowerCase();
    if (!body) return false;
    return body.includes(tip) || tip.includes(body.slice(0, Math.min(36, body.length)));
  });
}

/** Default Say-this / Not-this opening lines (always spoken before the quotes). */
export function exampleOpeningLines(opts: {
  hasGood: boolean;
  hasBad: boolean;
  side?: 'good' | 'bad' | 'pair';
}): string[] {
  const side =
    opts.side ||
    (opts.hasGood && opts.hasBad ? 'pair' : opts.hasBad ? 'bad' : 'good');
  if (side === 'bad') {
    return [
      'Now take a look at what to avoid.',
      'Hear why this version falls flat.',
    ];
  }
  if (side === 'good') {
    return [
      'Now take a look at how this plays out.',
      'Listen to the stronger version.',
    ];
  }
  return [
    'Now take a look at how this plays out.',
    'I will read the Say this, then the Not this.',
  ];
}

/**
 * Ensure an example page always starts with coach framing, then on-screen quotes.
 * Repairs locked/old payloads that jumped straight into the dialogue.
 */
export function buildExamplePageSpokenBeats(opts: {
  good?: string;
  bad?: string;
  stored?: string[];
  side?: 'good' | 'bad' | 'pair';
  close?: string;
}): string[] {
  const good = (opts.good || '').trim();
  const bad = (opts.bad || '').trim();
  const teach = [good, bad].filter(Boolean);
  const stored = normalizeSpokenBeats(opts.stored);
  const side =
    opts.side ||
    (good && bad ? 'pair' : bad && !good ? 'bad' : 'good');

  const defaultOpens = exampleOpeningLines({
    hasGood: Boolean(good),
    hasBad: Boolean(bad),
    side,
  });
  const defaultClose =
    (opts.close || '').trim() ||
    (side === 'pair'
      ? 'Hold onto the stronger version.'
      : "Alright. Let's keep going.");

  if (!teach.length) {
    return buildScopedPageBeats({
      open: defaultOpens,
      teach: [],
      close: defaultClose,
    });
  }

  // Keep a stored open only when it is coach framing, not the quote itself.
  const storedOpen = stored[0] || '';
  const storedClose = stored.length > 1 ? stored[stored.length - 1] : '';
  const openIsFraming =
    Boolean(storedOpen) && !beatLooksLikeBody(storedOpen, teach);
  const closeIsFraming =
    Boolean(storedClose) &&
    storedClose !== storedOpen &&
    !beatLooksLikeBody(storedClose, teach);

  const opens = openIsFraming
    ? [storedOpen, ...defaultOpens.slice(1)].slice(0, 2)
    : defaultOpens;

  return buildScopedPageBeats({
    open: opens,
    teach,
    close: closeIsFraming ? storedClose : defaultClose,
  });
}

/** Prefer 1–2 meaty body sentences as coach teach highlights. */
export function pickTeachHighlights(sentences: string[], max = 2): string[] {
  const cleaned = sentences.map((s) => s.trim()).filter(Boolean);
  const scored = cleaned
    .filter((t) => t.length >= 48 && t.length <= COACH_CLEAN_BEAT_MAX_LEN)
    .map((t) => {
      let score = t.length;
      const low = t.toLowerCase();
      if (/(help|so that|outcome|because|when you)/.test(low)) score += 40;
      return { t, score };
    })
    .sort((a, b) => b.score - a.score);
  if (scored.length) return scored.slice(0, max).map((x) => x.t);
  // Prefer full sentences that fit a clean beat; oversize ones need pagination.
  return cleaned.filter((t) => t.length >= 24 && t.length <= COACH_CLEAN_BEAT_MAX_LEN).slice(0, max);
}

/** Close-beat handoff kinds — must match what the learner actually sees next. */
export type CoachHandoff =
  | 'continue_reading'
  | 'examples'
  | 'practice'
  | 'assessment'
  | 'complete'
  | 'none';

const PRACTICE_CLOSE_RE =
  /\b(put (that|this|it) to (use|work)|apply (this|it|that|these|those)|next up|try this|your turn to practice|time to practice|checkpoint|quiz|guided practice|test yourself|check your understanding|in your team discussions)\b/i;

const AFFORDANCE_RE =
  /\b(try again|hit(?: the)? retry|press(?: the)? (?:retry|try again|continue|submit|next)(?: button)?|click(?: the)? (?:retry|try again|continue|submit|button)|tap(?: the)? (?:retry|try again|button)|use the (?:retry|try again) button|(?:retry|try again) button|hit continue|press continue)\b/i;

export function classifyNextHandoff(nextScreenType: string | null | undefined): CoachHandoff {
  const bt = (nextScreenType || '').trim().toLowerCase();
  if (!bt) return 'none';
  if (bt === 'complete' || bt === 'module_complete') return 'complete';
  if (bt.startsWith('module_assessment')) return 'assessment';
  if (
    bt.startsWith('checkpoint_') ||
    bt.startsWith('activity_') ||
    bt === 'quiz' ||
    bt.startsWith('quiz_')
  ) {
    return 'practice';
  }
  if (bt === 'read' || bt === 'reading' || bt.startsWith('read_')) {
    return bt.includes('example') ? 'examples' : 'continue_reading';
  }
  if (bt.includes('example')) return 'examples';
  return 'continue_reading';
}

function fallbackCloseForHandoff(handoff: CoachHandoff): string {
  switch (handoff) {
    case 'practice':
      return "Alright. Let's put that to use.";
    case 'examples':
      return "Next, let's see two different ways to handle this.";
    case 'assessment':
      return "Alright. When you're ready, we'll take this live.";
    case 'complete':
      return 'Nice work locking that in.';
    case 'none':
      return 'Solid. Hold onto that.';
    default:
      return "Alright. Let's keep going.";
  }
}

/**
 * Rewrite a stored close beat when it promises the wrong next-screen type
 * (common on older content generated before handoff-aware closes).
 */
export function alignSpokenCloseToNext(
  beats: string[],
  nextScreenType: string | null | undefined,
): string[] {
  const cleaned = normalizeSpokenBeats(beats);
  if (cleaned.length < 1) return cleaned;
  const handoff = classifyNextHandoff(nextScreenType);
  const last = cleaned[cleaned.length - 1];
  let close = last;
  if (handoff !== 'practice' && PRACTICE_CLOSE_RE.test(close)) {
    close = fallbackCloseForHandoff(handoff);
  } else if (AFFORDANCE_RE.test(close)) {
    close = fallbackCloseForHandoff(handoff);
  }
  if (close === last) return cleaned;
  return [...cleaned.slice(0, -1), close];
}

/** Strip coach lines that invent retry/continue buttons the UI does not have. */
export function sanitizeCoachAffordanceLine(
  text: string,
  fallback = 'Not quite. Rethink what that choice signals, then pick a stronger move.',
): string {
  const t = (text || '').trim();
  if (!t) return fallback;
  if (AFFORDANCE_RE.test(t)) return fallback;
  return t;
}

/** Reserved left column width for floating coach (closed panel). */
export const COACH_LANE_WIDTH = 380;
