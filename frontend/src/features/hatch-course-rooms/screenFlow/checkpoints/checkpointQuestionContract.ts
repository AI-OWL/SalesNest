/**
 * Shared typed-question contract for Feature 1 (post-read check) and future
 * sequential knowledge-check sessions.
 *
 * One "item" = one interaction type + a primary payload + pre-generated
 * alternate payloads (same type). Wrong → show explanation → swap alternate.
 *
 * Interaction field shapes reuse CheckpointConfig payloads;
 * `explanation` is required on every variant for the retry UX.
 */

import {
  CHECKPOINT_BLOCK_TO_KIND,
  isCheckpointBlockType,
  type BuildTheResponseConfig,
  type CheckpointBlockType,
  type CheckpointConfig,
  type CircleTheCategoryConfig,
  type FillInTheBlankConfig,
  type McqConfig,
  type PredictThenRevealConfig,
  type RankByPriorityConfig,
  type TrafficLightConfig,
  type TrueFalseConfig,
  type TuneTheLineConfig,
  type TypeAnswerConfig,
} from './checkpointTypes';

/** Extra fields every authored/generated variant carries for Feature 1 retry UX. */
export type CheckpointExplanationFields = {
  /** Shown after a wrong answer before (or while) swapping to an alternate. */
  explanation: string;
};

export type FillInTheBlankVariant = FillInTheBlankConfig & CheckpointExplanationFields;
export type TrafficLightVariant = TrafficLightConfig & CheckpointExplanationFields;
export type PredictThenRevealVariant = PredictThenRevealConfig & CheckpointExplanationFields;
export type TuneTheLineVariant = TuneTheLineConfig & CheckpointExplanationFields;
export type BuildTheResponseVariant = BuildTheResponseConfig & CheckpointExplanationFields;
export type CircleTheCategoryVariant = CircleTheCategoryConfig & CheckpointExplanationFields;
export type RankByPriorityVariant = RankByPriorityConfig & CheckpointExplanationFields;
export type McqVariant = McqConfig & CheckpointExplanationFields;
export type TrueFalseVariant = TrueFalseConfig & CheckpointExplanationFields;
export type TypeAnswerVariant = TypeAnswerConfig & CheckpointExplanationFields;

/** Payload+explanation keyed by block type. */
export type CheckpointQuestionVariantByType = {
  checkpoint_fill_blank: FillInTheBlankVariant;
  checkpoint_traffic_light: TrafficLightVariant;
  checkpoint_predict_reveal: PredictThenRevealVariant;
  checkpoint_tune_the_line: TuneTheLineVariant;
  checkpoint_build_response: BuildTheResponseVariant;
  checkpoint_circle_category: CircleTheCategoryVariant;
  checkpoint_rank_priority: RankByPriorityVariant;
  checkpoint_mcq: McqVariant;
  checkpoint_true_false: TrueFalseVariant;
  checkpoint_type_answer: TypeAnswerVariant;
};

export type CheckpointQuestionVariant =
  CheckpointQuestionVariantByType[CheckpointBlockType];

/**
 * One sequential slot in a multi-question session (e.g. post-read pack item).
 * `primary` + `alternates` must all share `type`.
 */
export type CheckpointQuestionItem = {
  [K in CheckpointBlockType]: {
    id: string;
    type: K;
    /** Sub-point of the preceding read this slot is meant to test. */
    taughtPoint?: string;
    primary: CheckpointQuestionVariantByType[K];
    /** Related variants (same type); used after wrong answers. */
    alternates: CheckpointQuestionVariantByType[K][];
  };
}[CheckpointBlockType];

/**
 * Bundled sequential session (Feature 1 post-read: length 3).
 * Kept here so Stage 2 can nest this on read JSONB without reshaping.
 */
export type SequentialCheckpointSession = {
  version: 1;
  items: CheckpointQuestionItem[];
};

export type PostReadCheck = SequentialCheckpointSession;

export type CheckpointQuestionResult = {
  correct: boolean;
  /** Prefer variant.explanation; may fall back to type-specific reveal text. */
  explanation: string;
  /** Coach-style nudge from the interaction (optional). */
  nudge?: string | null;
};

/** Strip explanation so legacy CheckpointConfig consumers stay unchanged. */
export function toCheckpointConfig(
  variant: CheckpointQuestionVariant,
): CheckpointConfig {
  const { explanation: _e, ...rest } = variant;
  void _e;
  return rest as CheckpointConfig;
}

export function explanationOf(variant: CheckpointQuestionVariant): string {
  const text = typeof variant.explanation === 'string' ? variant.explanation.trim() : '';
  if (text) return text;
  // Predict-reveal historically embeds teaching copy in `reveal`.
  if ('reveal' in variant && typeof variant.reveal === 'string') {
    return variant.reveal.trim();
  }
  return '';
}

export type NextQuestionPick = {
  key: string;
  variant: CheckpointQuestionVariant;
};

function variantFingerprint(variant: CheckpointQuestionVariant): string {
  try {
    const { explanation: _e, ...rest } = variant as CheckpointQuestionVariant & {
      explanation?: string;
    };
    return JSON.stringify(rest);
  } catch {
    return String((variant as { explanation?: string }).explanation || '');
  }
}

/**
 * Next unused related question after a wrong answer.
 * Prefers unused alternates that are not the same as the last shown variant.
 * Recycles unused-looking alternates before repeating the primary.
 */
export function pickNextAlternate(
  item: CheckpointQuestionItem,
  usedKeys: ReadonlySet<string>,
  lastVariant?: CheckpointQuestionVariant | null,
): NextQuestionPick | null {
  const lastFp = lastVariant ? variantFingerprint(lastVariant) : '';
  const unused: NextQuestionPick[] = [];
  for (let i = 0; i < item.alternates.length; i += 1) {
    const variant = item.alternates[i];
    if (!variant) continue;
    const key = alternateKey(item.id, i);
    if (usedKeys.has(key)) continue;
    unused.push({ key, variant });
  }
  const different = unused.find((row) => variantFingerprint(row.variant) !== lastFp);
  if (different) return different;
  if (unused[0]) return unused[0];

  // All keys used — cycle unused-looking alternates that still differ from last.
  for (let i = 0; i < item.alternates.length; i += 1) {
    const variant = item.alternates[i];
    if (!variant) continue;
    if (variantFingerprint(variant) === lastFp) continue;
    return {
      key: `${alternateKey(item.id, i)}::cycle:${usedKeys.size}`,
      variant,
    };
  }
  return null;
}

export function primaryKey(itemId: string): string {
  return `${itemId}::primary`;
}

export function alternateKey(itemId: string, index: number): string {
  return `${itemId}::alt:${index}`;
}

/**
 * Pick a starting variant for a rematch attempt.
 * seed 0 → primary; seed > 0 rotates through alternates so the question set changes.
 */
export function pickStartingVariant(
  item: CheckpointQuestionItem,
  seed: number,
): { key: string; variant: CheckpointQuestionVariant } {
  const alts = Array.isArray(item.alternates) ? item.alternates : [];
  if (seed <= 0 || alts.length === 0) {
    return { key: primaryKey(item.id), variant: item.primary as CheckpointQuestionVariant };
  }
  const idx = (Math.max(0, seed) - 1) % alts.length;
  const variant = alts[idx];
  if (!variant) {
    return { key: primaryKey(item.id), variant: item.primary as CheckpointQuestionVariant };
  }
  return { key: alternateKey(item.id, idx), variant: variant as CheckpointQuestionVariant };
}

export function isCheckpointQuestionItem(value: unknown): value is CheckpointQuestionItem {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || !row.id.trim()) return false;
  if (typeof row.type !== 'string' || !isCheckpointBlockType(row.type)) return false;
  if (!isVariantShape(row.primary)) return false;
  if (!Array.isArray(row.alternates)) return false;
  return row.alternates.every((alt) => isVariantShape(alt));
}

function isVariantShape(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const explanation = (value as { explanation?: unknown }).explanation;
  return typeof explanation === 'string';
}

export function checkpointKindForType(type: CheckpointBlockType) {
  return CHECKPOINT_BLOCK_TO_KIND[type];
}

export const CHECKPOINT_QUESTION_TYPE_LABELS: Record<CheckpointBlockType, string> = {
  checkpoint_fill_blank: 'Fill in the blank',
  checkpoint_traffic_light: 'Traffic light',
  checkpoint_predict_reveal: 'Predict then reveal',
  checkpoint_tune_the_line: 'Tune the line',
  checkpoint_build_response: 'Build the response',
  checkpoint_circle_category: 'Circle the category',
  checkpoint_rank_priority: 'Rank by priority',
  checkpoint_mcq: 'Multiple choice',
  checkpoint_true_false: 'True or false',
  checkpoint_type_answer: 'Type the answer',
};
