/**
 * Varied wrong-answer / retry phrasing for universal checkpoints.
 */

export type CheckpointRetryKind =
  | 'tap'
  | 'drag-zone'
  | 'slider'
  | 'build-order'
  | 'rank'
  | 'category';

const VARIANTS: Record<CheckpointRetryKind, string[]> = {
  tap: [
    'Not quite — try starting from what you already know.',
    'Close, but walk me through how you got there.',
    'Try thinking about it from a different angle.',
  ],
  'drag-zone': [
    "Not quite — that line doesn't belong there. Try another bin.",
    'Close — rethink what that reply actually does to the deal.',
    'Try a different zone — what does that line really signal?',
  ],
  slider: [
    'Close — nudge toward the middle zone and check again.',
    'Almost — land in the marked band, then check.',
    'Not there yet — slide until the tone sits in the sweet spot.',
  ],
  'build-order': [
    'Order slipped — cleared. Build it from the start.',
    'Not that sequence — reset and try the next piece first.',
    'Close — rethink which phrase comes before the rest.',
  ],
  rank: [
    'Not quite — rethink which signal carries the most weight.',
    'Close — what would you bet on first when qualifying?',
    'Try again — reorder by importance, not by what sounds nice.',
  ],
  category: [
    'Not that bucket — try again.',
    'Close — what is the buyer really stuck on?',
    'Try another category — name the objection type first.',
  ],
};

export function pickCheckpointRetryNudge(kind: CheckpointRetryKind): string {
  const list = VARIANTS[kind];
  return list[Math.floor(Math.random() * list.length)] ?? list[0];
}
