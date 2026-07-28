/**
 * Isolate the REP's spoken line and a concise pedagogical "lever" phrase.
 *
 * Spot-the-shift only fires when the source has genuine dialogue / strong-example
 * structure (Buyer/Rep labels, or "a strong rep responds/might say" + quote).
 * Plain narrative paragraphs must NOT qualify — skip the checkpoint instead.
 */

const OPEN_QUOTES = `'"\u2018\u201c`;
const CLOSE_FOR: Record<string, string> = {
  "'": "'",
  '"': '"',
  '\u2018': '\u2019',
  '\u201c': '\u201d',
};

/** Max lever length — "tap the phrase", not a whole instructive sentence. */
const MAX_LEVER_LEN = 90;
const MIN_LEVER_LEN = 18;

const ACK_OPENER =
  /^(i (completely )?understand|i hear you|that'?s a great (approach|point|question)|fair\b|i get (that|it)|i know|you'?re right|absolutely|of course)\b/i;

const SOFT_CLOSE = /^(let'?s |would you|can we |shall we )/i;

const OUTCOME_HINT =
  /\b(shorten|reduce|reduces|reducing|increase|increases|increasing|boost|cut|simulate|replicate|enhance|save|ramp|roi|readiness|pipeline|velocity|onboarding|productivity|revenue|distinguish|complement)\b/i;

const PRODUCT_HINT =
  /\b(SalesNest|our (?:platform|product|AI|program|solution|tool)|peer roleplay)\b/i;

const CAPABILITY = /\b(can|will|could)\s+[a-z]/i;

/** Explicit strong-example / dialogue anchors — NOT generic "for example" / "highlight how". */
const STRONG_EXAMPLE_ANCHORS: RegExp[] = [
  /a strong rep responds?,?/i,
  /strong rep responds?,?/i,
  /a strong (?:rep )?might say,?/i,
  /a strong (?:rep|response)\b[^'"\u2018\u201c]{0,48}/i,
  /a strong example could be,?/i,
  /strong (?:example|rep)\b[^'"\u2018\u201c]{0,48}/i,
  /more effective response would be:?/i,
];

const WEAK_EXAMPLE_MARKERS =
  /\b(weak (?:rep|response|example)|consider a weak|a weak response might)\b/i;

function cleanSpeech(raw: string): string {
  return raw
    .replace(/^Rep:\s*/i, '')
    .replace(/^['"\u2018\u201c]/, '')
    .replace(/['"\u2019\u201d]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isApostropheInWord(text: string, i: number): boolean {
  const prev = text[i - 1];
  const next = text[i + 1];
  return /[A-Za-z]/.test(prev || '') && /[A-Za-z]/.test(next || '');
}

function extractBalancedQuote(text: string, from: number): string | null {
  const slice = text.slice(from);
  const openMatch = slice.match(new RegExp(`^[\\s,]*([${OPEN_QUOTES}])`));
  if (!openMatch) return null;
  const open = openMatch[1];
  const close = CLOSE_FOR[open] ?? open;
  const start = openMatch[0].length;

  for (let i = start; i < slice.length; i++) {
    const ch = slice[i];
    const isClose =
      ch === close ||
      (close === "'" && (ch === "'" || ch === '\u2019')) ||
      (close === '\u2019' && ch === "'");
    if (!isClose) continue;
    if (close === "'" || close === '\u2019') {
      if (isApostropheInWord(slice, i)) continue;
    }
    const candidate = slice.slice(start, i).trim();
    if (candidate.length >= 20) return cleanSpeech(candidate);
  }
  return null;
}

/**
 * True when the blob has real Buyer/Rep (or Prospect/Rep) labeled turns —
 * not merely the word "buyer" in narrative prose.
 */
export function hasLabeledDialogue(text: string): boolean {
  return (
    /(?:^|\n)\s*(?:Buyer|Prospect|Customer)\s*:/i.test(text) &&
    /(?:^|\n)\s*Rep\s*:/i.test(text)
  );
}

/**
 * True when the blob has an explicit strong-example quote structure
 * ("a strong rep responds/might say, '…'"). Generic "For example, if…" does not qualify.
 */
export function hasStrongExampleQuote(text: string): boolean {
  if (WEAK_EXAMPLE_MARKERS.test(text) && !/strong (?:rep|example|response)/i.test(text)) {
    return false;
  }
  for (const anchor of STRONG_EXAMPLE_ANCHORS) {
    const m = text.match(anchor);
    if (!m || m.index == null) continue;
    if (extractBalancedQuote(text, m.index + m[0].length)) return true;
  }
  return false;
}

/** Gate: only structured dialogue / strong-example content is eligible. */
export function hasSpotTheShiftStructure(text: string): boolean {
  const t = text.replace(/\*\*/g, '').trim();
  if (!t) return false;
  if (WEAK_EXAMPLE_MARKERS.test(t) && !hasStrongExampleQuote(t) && !hasLabeledDialogue(t)) {
    return false;
  }
  return hasLabeledDialogue(t) || hasStrongExampleQuote(t);
}

/**
 * Pull only the rep's spoken content from a structured good_example / dialogue blob.
 * Returns null without labeled dialogue or a strong-example quoted line.
 */
export function extractRepSpeech(raw: string): string | null {
  const text = raw.replace(/\*\*/g, '').trim();
  if (!text) return null;

  // Labeled dialogue: "Buyer: …\nRep: …"
  if (hasLabeledDialogue(text)) {
    const labeled = text.match(/(?:^|\n)\s*Rep:\s*([\s\S]+)$/i);
    if (labeled?.[1]) {
      const speech = cleanSpeech(labeled[1]);
      if (speech.length >= 20) return speech;
    }
    return null;
  }

  // Explicit strong-example anchors + quoted speech only.
  for (const anchor of STRONG_EXAMPLE_ANCHORS) {
    const m = text.match(anchor);
    if (!m || m.index == null) continue;
    const quoted = extractBalancedQuote(text, m.index + m[0].length);
    if (quoted && quoted.length >= 20) return quoted;
  }

  // No plain-paragraph fallback — narrative tips are not spot-the-shift sources.
  return null;
}

function splitClauses(sentence: string): string[] {
  const parts = sentence
    .split(/(?<=,)\s+(?=(?:but|however|instead)\b)/i)
    .flatMap((p) => {
      const contrast = p.match(/^(.*?\b(?:but|however|instead),?\s+)(.+)$/i);
      if (contrast && contrast[2].trim().length >= MIN_LEVER_LEN) {
        return [contrast[2].trim()];
      }
      return [p.trim()];
    })
    .filter(Boolean);
  return parts.length ? parts : [sentence];
}

/** Prefer a short capability/outcome fragment over a full sentence. */
function condenseLever(s: string): string {
  let core = s.replace(/[.?!]+$/, '').trim();
  core = core.replace(/^(?:but|however|instead|in fact),?\s+/i, '');

  // "a 25% increase in pipeline velocity after implementing…"
  const pct = core.match(
    /\b(\d+%\s+(?:increase|decrease|boost|lift|reduction)\s+in\s+[a-z][a-z\s]{2,40}?)\b(?=\s+after|\s+when|\s+once|,|$)/i,
  );
  if (pct?.[1] && pct[1].length >= MIN_LEVER_LEN) {
    return pct[1].trim();
  }

  // "this investment can cut your onboarding time in half…"
  const capability = core.match(
    /\b((?:the\s+)?(?:investment\s+in\s+\w+\s+)?(?:can|will|could)\s+(?:drastically\s+|significantly\s+)?[a-z]+(?:\s+\w+){0,10})/i,
  );
  if (capability?.[1] && capability[1].length >= MIN_LEVER_LEN) {
    core = capability[1].trim();
  }

  // Product capability: "SalesNest's AI can simulate those scenarios"
  const productCap = s.match(
    /\b((?:SalesNest(?:'s|\u2019s)?|our)\s[\w\s']{0,40}?\b(?:can|will|could)\s+[a-z]+(?:\s+\w+){0,6})/i,
  );
  if (productCap?.[1] && productCap[1].length >= MIN_LEVER_LEN && productCap[1].length <= MAX_LEVER_LEN) {
    return productCap[1].trim().replace(/[.?!]+$/, '');
  }

  const trimmed = core.match(
    /^(.+?)(?:,\s+(?:reducing|increasing|providing|helping|ensuring|leaving|which|and\s+directly)\b.*)$/i,
  );
  if (trimmed?.[1] && trimmed[1].trim().length >= MIN_LEVER_LEN) {
    core = trimmed[1].trim();
  }

  // Drop soft-close wrappers: "let's consider that X" → X
  const unwrapped = core.match(
    /^(?:let'?s consider that|consider that)\s+(.+)$/i,
  );
  if (unwrapped?.[1] && unwrapped[1].length >= MIN_LEVER_LEN) {
    core = unwrapped[1].trim();
  }

  if (core.length > MAX_LEVER_LEN) {
    const slice = core.slice(0, MAX_LEVER_LEN);
    const boundary = Math.max(slice.lastIndexOf(','), slice.lastIndexOf(' '));
    if (boundary >= MIN_LEVER_LEN) core = slice.slice(0, boundary).trim();
  }

  return core.replace(/[.?!]+$/, '').trim();
}

/**
 * Within the rep's speech, pick a concise clause that carries the value claim.
 * Returns null when no clause scores confidently enough or stays too long.
 */
export function extractLeverPhrase(repSpeech: string): string | null {
  const cleaned = repSpeech.replace(/\*\*/g, '').trim();
  if (!cleaned) return null;

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  type Scored = { text: string; score: number };
  const scored: Scored[] = [];

  sentences.forEach((sentence, sentenceIdx) => {
    // Soft closes are never the lever ("Let's look at…", "Would you…").
    if (SOFT_CLOSE.test(sentence)) return;

    for (const clause of splitClauses(sentence)) {
      let focus = clause.trim();
      if (focus.length < MIN_LEVER_LEN) continue;
      if (ACK_OPENER.test(focus)) continue;
      if (SOFT_CLOSE.test(focus)) continue;

      const contrast = focus.match(/^(?:but|however|instead),?\s+(.+)$/i);
      if (contrast?.[1]) focus = contrast[1].trim();
      if (SOFT_CLOSE.test(focus)) continue;

      let score = 0;
      if (OUTCOME_HINT.test(focus)) score += 3;
      if (CAPABILITY.test(focus)) score += 2;
      if (PRODUCT_HINT.test(focus)) score += 2;
      if (/\d+%|\$\d+/.test(focus)) score += 1;
      // Prefer claim sentences after an empathy beat, but not trailing CTAs.
      score += Math.min(sentenceIdx, 2);

      const condensed = condenseLever(focus);
      if (condensed.length < MIN_LEVER_LEN) continue;
      if (!cleaned.includes(condensed)) continue;
      if (SOFT_CLOSE.test(condensed)) continue;

      // Strongly prefer tap-sized phrases over full sentences.
      if (condensed.length <= 55) score += 3;
      else if (condensed.length <= MAX_LEVER_LEN) score += 1;
      else continue;

      // Prefer outcome verbs over vague "can project / can discuss" CTAs.
      if (
        /\b(shorten|reduce|simulate|replicate|cut|boost|increase|enhance|distinguish)\b/i.test(
          condensed,
        )
      ) {
        score += 2;
      }

      scored.push({ text: condensed, score });
    }
  });

  scored.sort((a, b) => b.score - a.score || a.text.length - b.text.length);
  const best = scored.find((s) => s.score >= 3);
  return best?.text ?? null;
}

export type SpotTheShiftPrep = {
  display: string;
  lever: string;
};

/**
 * Prepare a spot-the-shift quote, or null when structure/lever confidence is low.
 */
export function prepareSpotTheShiftQuote(rawGood: string): SpotTheShiftPrep | null {
  if (!hasSpotTheShiftStructure(rawGood)) return null;
  const speech = extractRepSpeech(rawGood);
  if (!speech) return null;
  const lever = extractLeverPhrase(speech);
  if (!lever) return null;
  return { display: speech, lever };
}

export function wrapLeverInBold(display: string, lever: string): string {
  const idx = display.indexOf(lever);
  if (idx < 0) return `**${lever}**`;
  return `${display.slice(0, idx)}**${lever}**${display.slice(idx + lever.length)}`;
}
