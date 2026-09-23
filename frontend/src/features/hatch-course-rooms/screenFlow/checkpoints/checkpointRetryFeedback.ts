/**
 * Varied wrong-answer nudges for universal checkpoints.
 * Teacher voice: guide the thinking, never bare "try again".
 */

export type CheckpointRetryKind =
  | 'tap'
  | 'drag-zone'
  | 'slider'
  | 'build-order'
  | 'rank'
  | 'category'
  | 'mcq'
  | 'trueFalse'
  | 'typeAnswer';

const VARIANTS: Record<CheckpointRetryKind, string[]> = {
  tap: [
    'Not quite. Start from what you already know about this buyer.',
    'Close. Walk yourself through why that option felt right.',
    'Almost. Look at it from the buyer side for a second.',
  ],
  'drag-zone': [
    "Not quite. That line doesn't belong there. What does it really signal?",
    'Close. Rethink what that reply does to the deal.',
    'Almost. Sort by the signal, not by how polished it sounds.',
  ],
  slider: [
    'Close. Try the next take and listen for the one that does not overreach.',
    'Almost. Step toward the other pole and lock the line you would actually say.',
    'Not that take. Tune one step at a time until the tone sits in the middle.',
  ],
  'build-order': [
    'Order slipped. Cleared. Build it from the first piece.',
    'Not that sequence. Reset and lead with the opening move.',
    'Close. Rethink which phrase comes before the rest.',
  ],
  rank: [
    'Not quite. Rethink which signal carries the most weight.',
    'Close. What would you bet on first when qualifying?',
    'Almost. Rank by importance to the deal, not by what sounds nice.',
  ],
  category: [
    'Not that bucket. Name the objection type first.',
    'Close. What is the buyer really stuck on?',
    'Almost. Pick the category that matches the real friction.',
  ],
  mcq: [
    'Not that option. Re-read the stem against the lesson point.',
    'Close. Which choice matches what was just taught?',
    'Almost. Eliminate the feature-pitch distractor first.',
  ],
  trueFalse: [
    'Not quite. Check the claim against the rule in the lesson.',
    'Close. Would a strong rep actually do that?',
    'Almost. Look for the common misconception in the statement.',
  ],
  typeAnswer: [
    'Not quite. Use the lesson language — a short phrase is enough.',
    'Close. What principle did the lesson name?',
    'Almost. Try a paraphrase of the key term from the read.',
  ],
};

export function pickCheckpointRetryNudge(kind: CheckpointRetryKind): string {
  const list = VARIANTS[kind];
  return list[Math.floor(Math.random() * list.length)] ?? list[0];
}
