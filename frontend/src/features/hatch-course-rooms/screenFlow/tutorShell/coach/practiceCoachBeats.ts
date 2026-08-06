/**
 * Resolve coach framing + answer-monitor beats for checkpoints / activities.
 * Uses stored spokenBeats when present; otherwise builds deterministic fallbacks
 * so existing courses still get a tutor voice without regenerating content.
 */

import { sanitizeCoachAffordanceLine } from './spokenBeats';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function cleanBeats(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((b) => (typeof b === 'string' ? b.trim() : ''))
    .filter(Boolean);
}

function firstStr(...values: unknown[]): string {
  for (const v of values) {
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

function defaultInstruction(blockType: string): string {
  const bt = (blockType || '').toLowerCase();
  if (bt.includes('fill_blank')) return 'Choose the phrase that belongs in the blank.';
  if (bt.includes('traffic_light')) return 'Sort each line into the right traffic light.';
  if (bt.includes('predict')) return 'Predict the outcome, then check the reveal.';
  if (bt.includes('rank')) return 'Rank these in the right priority order.';
  if (bt.includes('build_response')) return 'Build the strongest response from the chips.';
  if (bt.includes('tune_the_line')) return 'Tune the slider until the line feels right.';
  if (bt.includes('circle_category')) return 'Tap the category that fits.';
  if (bt.startsWith('activity_')) return 'Work the activity through. Decide, then lock it in.';
  return 'Work this practice through, then lock in your answer.';
}

export type PracticeCoachBeats = {
  framing: string[];
  onWrong: string[];
  onCorrect: string[];
};

/** Ensure coach player always has at least one speakable line. */
export function padPracticeBeats(beats: string[], filler = 'Take your time.'): string[] {
  const cleaned = beats.map((b) => b.trim()).filter(Boolean);
  if (cleaned.length >= 1) return cleaned;
  return [filler];
}

export function resolvePracticeCoachBeats(opts: {
  blockType?: string;
  payload?: Record<string, unknown> | null;
  title?: string;
  instruction?: string;
}): PracticeCoachBeats {
  const payload = asRecord(opts.payload);
  const blockType = (opts.blockType || '').trim();
  const instruction =
    firstStr(
      opts.instruction,
      payload.instruction,
      payload.instructions,
      payload.helperText,
      payload.helper_text,
      payload.subtitle,
      payload.description,
      payload.task,
    ) || defaultInstruction(blockType);

  const storedFraming = cleanBeats(payload.spokenBeats);
  const framing =
    storedFraming.length >= 1
      ? storedFraming
      : [
          blockType.startsWith('checkpoint_')
            ? 'Alright. Time to put that to work.'
            : 'Alright. Your turn to practice.',
          instruction.endsWith('.') ? instruction : `${instruction.replace(/\.$/, '')}.`,
        ];

  const storedWrong = cleanBeats(payload.spokenBeatsOnWrong);
  const storedCorrect = cleanBeats(payload.spokenBeatsOnCorrect);
  const wrongFallback =
    'Not quite. Rethink what that choice signals, then pick a stronger move.';

  return {
    framing: padPracticeBeats(framing),
    onWrong: padPracticeBeats(
      (storedWrong.length ? storedWrong : [wrongFallback]).map((line) =>
        sanitizeCoachAffordanceLine(line, wrongFallback),
      ),
    ),
    onCorrect: padPracticeBeats(
      storedCorrect.length ? storedCorrect : ["That's it. Nice work."],
    ),
  };
}
