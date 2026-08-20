/**
 * Outcome beat scripts for checkpoints / quiz / activities.
 *
 * Sequence:
 *   1. reaction  → Rive wrong|correct + short line ("Not quite right.")
 *   2. pause     → brief breath
 *   3. talk…     → guidance with talking animation
 *
 * Plain `spokenBeatsOnWrong` / `spokenBeatsOnCorrect`:
 *   - first string  → reaction line (spoken with the reaction anim)
 *   - rest          → talking guidance after the pause
 *   - single long string with 2+ sentences → first sentence = reaction, rest = guide
 */

export type CoachReactionOutcome = 'wrong' | 'correct';

export type CoachBeatCue =
  | { kind: 'reaction'; outcome: CoachReactionOutcome; line?: string }
  | { kind: 'pause'; ms: number }
  | { kind: 'talk'; text: string };

/** Breath after wrong/correct clip before guidance TTS. */
export const COACH_POST_REACTION_PAUSE_MS = 400;

/** Short lines spoken *with* the reaction animation. */
export const DEFAULT_WRONG_REACTION_LINE = 'Not quite.';
export const DEFAULT_CORRECT_REACTION_LINE = 'Nice catch.';

/** Follow-up guidance spoken with the talking animation after the pause. */
export const DEFAULT_WRONG_GUIDE_LINE =
  'Rethink what that choice signals to the buyer, then pick the stronger move.';
export const DEFAULT_CORRECT_GUIDE_LINE =
  "That's the principle. Lock it in and keep going.";

const REACTION_RE = /^__reaction:(wrong|correct)__$/i;
const PAUSE_RE = /^__pause(?::(\d+))?__$/i;

function cleanTalkLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function parseCoachBeatCues(raw: unknown): CoachBeatCue[] {
  if (!Array.isArray(raw)) return [];
  const cues: CoachBeatCue[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const line = item.trim();
    if (!line) continue;

    const reaction = line.match(REACTION_RE);
    if (reaction) {
      cues.push({
        kind: 'reaction',
        outcome: reaction[1].toLowerCase() as CoachReactionOutcome,
      });
      continue;
    }

    const pause = line.match(PAUSE_RE);
    if (pause) {
      const ms = pause[1] ? Number(pause[1]) : COACH_POST_REACTION_PAUSE_MS;
      cues.push({
        kind: 'pause',
        ms: Number.isFinite(ms) && ms >= 0 ? ms : COACH_POST_REACTION_PAUSE_MS,
      });
      continue;
    }

    const text = cleanTalkLine(line);
    if (text) cues.push({ kind: 'talk', text });
  }
  return cues;
}

function defaultReactionLine(outcome: CoachReactionOutcome): string {
  return outcome === 'wrong'
    ? DEFAULT_WRONG_REACTION_LINE
    : DEFAULT_CORRECT_REACTION_LINE;
}

function defaultGuideLine(outcome: CoachReactionOutcome): string {
  return outcome === 'wrong' ? DEFAULT_WRONG_GUIDE_LINE : DEFAULT_CORRECT_GUIDE_LINE;
}

function splitReactionAndGuide(
  outcome: CoachReactionOutcome,
  lines: string[],
): { reactionLine: string; guides: string[] } {
  if (lines.length >= 2) {
    return { reactionLine: lines[0], guides: lines.slice(1) };
  }

  if (lines.length === 1) {
    const parts = lines[0]
      .split(/(?<=[.!?])\s+/)
      .map(cleanTalkLine)
      .filter(Boolean);
    // "Not quite. Rethink…" → reaction + guide
    if (parts.length >= 2 && parts[0].length <= 56) {
      return {
        reactionLine: parts[0],
        guides: [parts.slice(1).join(' ')],
      };
    }
    // Short single line → use as reaction, add default guide
    if (lines[0].length <= 56) {
      return {
        reactionLine: lines[0],
        guides: [defaultGuideLine(outcome)],
      };
    }
    // Long single line → default short reaction + full line as guide
    return {
      reactionLine: defaultReactionLine(outcome),
      guides: [lines[0]],
    };
  }

  return {
    reactionLine: defaultReactionLine(outcome),
    guides: [defaultGuideLine(outcome)],
  };
}

/**
 * Build: reaction(+line) → pause → talk…
 */
export function buildOutcomeBeatScript(
  outcome: CoachReactionOutcome,
  guidanceBeats: string[],
  opts?: { pauseMs?: number },
): CoachBeatCue[] {
  const pauseMs = opts?.pauseMs ?? COACH_POST_REACTION_PAUSE_MS;
  const parsed = parseCoachBeatCues(guidanceBeats);
  const talks = parsed
    .filter((c): c is { kind: 'talk'; text: string } => c.kind === 'talk')
    .map((c) => c.text);

  const plain =
    talks.length > 0
      ? talks
      : guidanceBeats.map(cleanTalkLine).filter(Boolean);

  const { reactionLine, guides } = splitReactionAndGuide(outcome, plain);

  return [
    { kind: 'reaction', outcome, line: reactionLine },
    { kind: 'pause', ms: pauseMs },
    ...guides.map((text) => ({ kind: 'talk' as const, text })),
  ];
}

export function talkTextsFromScript(script: CoachBeatCue[]): string[] {
  const out: string[] = [];
  for (const cue of script) {
    if (cue.kind === 'reaction' && cue.line) out.push(cue.line);
    if (cue.kind === 'talk') out.push(cue.text);
  }
  return out;
}
