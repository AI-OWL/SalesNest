/**
 * Phase-based flow: 5 phases, progressive reveal. No new blocks — reorder only.
 * Phase 1: intro, quick_answer
 * Phase 2: flashcard, key_takeaway (key_takeaway gated until flashcard done)
 * Phase 3: signal_match, phrase_picker (phrase_picker gated until signal_match done)
 * Phase 4: interactive_call
 * Phase 5: game_plan, debrief (debrief gated until game_plan saved)
 */

import type { Block } from './types';
import {
  isIntroBlock,
  isQuickAnswerBlock,
  isFlashcardBlock,
  isKeyTakeawayBlock,
  isSignalMatchBlock,
  isPhrasePickerBlock,
  isInteractiveCallBlock,
  isGamePlanBlock,
  isDebriefBlock,
} from './types';

export const PHASE_BLOCK_ORDER: Block['type'][] = [
  'intro',
  'quick_answer',
  'flashcard',
  'key_takeaway',
  'signal_match',
  'phrase_picker',
  'interactive_call',
  'game_plan',
  'debrief',
];

const typeGuards = [
  isIntroBlock,
  isQuickAnswerBlock,
  isFlashcardBlock,
  isKeyTakeawayBlock,
  isSignalMatchBlock,
  isPhrasePickerBlock,
  isInteractiveCallBlock,
  isGamePlanBlock,
  isDebriefBlock,
] as const;

/** Build ordered list: first block of each type in PHASE_BLOCK_ORDER. */
export function buildOrderedBlocks(blocks: Block[]): Block[] {
  const result: Block[] = [];
  for (const guard of typeGuards) {
    const found = blocks.find((b) => guard(b));
    if (found) result.push(found);
  }
  return result;
}

/** Phase 1..5 for index in the 9-block ordered list. */
export function getPhaseForIndex(index: number): number {
  if (index <= 1) return 1;
  if (index <= 3) return 2;
  if (index <= 5) return 3;
  if (index === 6) return 4;
  return 5;
}

/** Block index -> index of block that must be completed first (within-phase gate). */
const GATE_BEFORE_INDEX: Record<number, number> = {
  3: 2, // key_takeaway (3) after flashcard (2)
  5: 4, // phrase_picker (5) after signal_match (4)
  8: 7, // debrief (8) after game_plan (7)
};

export interface PhaseFlowState {
  currentPhase: number;
  coldAttempt: string;
  coldScore: number;
  callQuality: 'best' | 'ok' | 'weak' | null;
  gamePlanLines: { line1: string; line2: string };
  timerExpired: boolean;
}

export const initialPhaseFlowState: PhaseFlowState = {
  currentPhase: 1,
  coldAttempt: '',
  coldScore: 0,
  callQuality: null,
  gamePlanLines: { line1: '', line2: '' },
  timerExpired: false,
};

export interface PhaseFlowActions {
  setColdAttempt: (v: string) => void;
  setColdScore: (v: number) => void;
  setCallQuality: (v: PhaseFlowState['callQuality']) => void;
  setGamePlanLines: (v: PhaseFlowState['gamePlanLines']) => void;
  setTimerExpired: (v: boolean) => void;
}

/** Set of block indices that are locked (phase or within-phase gate). */
export function getLockedIndices(
  orderedBlocks: Block[],
  currentPhase: number,
  completedBlockIds: Set<string>
): Set<number> {
  const locked = new Set<number>();
  for (let i = 0; i < orderedBlocks.length; i++) {
    const phase = getPhaseForIndex(i);
    if (phase > currentPhase) {
      locked.add(i);
      continue;
    }
    const gateIndex = GATE_BEFORE_INDEX[i];
    if (gateIndex != null) {
      const gateBlockId = orderedBlocks[gateIndex]?.id;
      if (gateBlockId && !completedBlockIds.has(gateBlockId)) locked.add(i);
    }
  }
  return locked;
}

/** First index that is not completed and not locked; or orderedBlocks.length if all done. */
export function getSafeIndex(
  orderedBlocks: Block[],
  completedBlockIds: Set<string>,
  lockedIndices: Set<number>
): number {
  for (let i = 0; i < orderedBlocks.length; i++) {
    if (lockedIndices.has(i)) return i;
    if (!completedBlockIds.has(orderedBlocks[i]!.id)) return i;
  }
  return orderedBlocks.length;
}

/** When user completes block at this index, advance to this phase; null = module complete. */
const PHASE_LAST_INDEX: Record<number, number> = {
  1: 1, 2: 3, 3: 5, 4: 6, 5: 8,
};

export function getNextPhaseAfterComplete(completedIndex: number): number | null {
  const phase = getPhaseForIndex(completedIndex);
  const lastInPhase = PHASE_LAST_INDEX[phase];
  if (completedIndex !== lastInPhase) return null;
  if (phase >= 5) return null;
  return phase + 1;
}
