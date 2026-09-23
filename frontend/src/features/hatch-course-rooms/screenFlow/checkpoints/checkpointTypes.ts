/**
 * Universal checkpoint type contracts (shared across production ScreenContent + sandbox).
 * Block types on the API are checkpoint_* ; kinds below are the interaction discriminants.
 */

export type CheckpointKind =
  | 'fill-in-the-blank'
  | 'traffic-light'
  | 'predict-then-reveal'
  | 'tune-the-line'
  | 'build-the-response'
  | 'circle-the-category'
  | 'rank-by-priority'
  | 'mcq'
  | 'true-false'
  | 'type-answer';

/** Maps ScreenType / block_type → CheckpointKind */
export const CHECKPOINT_BLOCK_TO_KIND = {
  checkpoint_fill_blank: 'fill-in-the-blank',
  checkpoint_traffic_light: 'traffic-light',
  checkpoint_predict_reveal: 'predict-then-reveal',
  checkpoint_tune_the_line: 'tune-the-line',
  checkpoint_build_response: 'build-the-response',
  checkpoint_circle_category: 'circle-the-category',
  checkpoint_rank_priority: 'rank-by-priority',
  checkpoint_mcq: 'mcq',
  checkpoint_true_false: 'true-false',
  checkpoint_type_answer: 'type-answer',
} as const;

export type CheckpointBlockType = keyof typeof CHECKPOINT_BLOCK_TO_KIND;

export function isCheckpointBlockType(value: string): value is CheckpointBlockType {
  return value in CHECKPOINT_BLOCK_TO_KIND;
}

export type FillInTheBlankConfig = {
  kind?: 'fill-in-the-blank';
  sentence: string;
  options: string[];
  correct: string;
};

export type TrafficLightConfig = {
  kind?: 'traffic-light';
  prompt?: string;
  greenLabel: string;
  yellowLabel: string;
  redLabel: string;
  items: { id: string; text: string; zone: 'green' | 'yellow' | 'red' }[];
};

export type PredictThenRevealConfig = {
  kind?: 'predict-then-reveal';
  question: string;
  /** Exactly two choices (LLM may return a plain string[]). */
  options: string[];
  correctIndex: 0 | 1;
  reveal: string;
};

export type TuneTheLineConfig = {
  kind?: 'tune-the-line';
  leftLabel: string;
  rightLabel: string;
  variants: string[];
  correctMin: number;
  correctMax: number;
};

export type BuildTheResponseConfig = {
  kind?: 'build-the-response';
  prompt?: string;
  /** Chips in correct order; UI shuffles for display. */
  chips: string[];
};

export type CircleTheCategoryConfig = {
  kind?: 'circle-the-category';
  buyerLine: string;
  categories: string[];
  correct: string;
};

export type RankByPriorityConfig = {
  kind?: 'rank-by-priority';
  prompt?: string;
  /** Items in correct top→bottom order. */
  items: { id: string; text: string }[];
};

export type McqConfig = {
  kind?: 'mcq';
  question: string;
  options: string[];
  correct: string;
};

export type TrueFalseConfig = {
  kind?: 'true-false';
  statement: string;
  correct: boolean;
};

export type TypeAnswerConfig = {
  kind?: 'type-answer';
  prompt: string;
  /** Canonical answer + acceptable paraphrases (local normalize/fuzzy grade). */
  acceptedAnswers: string[];
  /** Optional: all keywords must appear in the normalized answer. */
  keywords?: string[];
  /** Optional max input length (characters). */
  maxLen?: number;
};

export type CheckpointConfig =
  | FillInTheBlankConfig
  | TrafficLightConfig
  | PredictThenRevealConfig
  | TuneTheLineConfig
  | BuildTheResponseConfig
  | CircleTheCategoryConfig
  | RankByPriorityConfig
  | McqConfig
  | TrueFalseConfig
  | TypeAnswerConfig;

export type FillBlankScreen = {
  type: 'checkpoint_fill_blank';
  id: string;
  payload: FillInTheBlankConfig;
};

export type TrafficLightScreen = {
  type: 'checkpoint_traffic_light';
  id: string;
  payload: TrafficLightConfig;
};

export type PredictRevealScreen = {
  type: 'checkpoint_predict_reveal';
  id: string;
  payload: PredictThenRevealConfig;
};

export type TuneTheLineScreen = {
  type: 'checkpoint_tune_the_line';
  id: string;
  payload: TuneTheLineConfig;
};

export type BuildResponseScreen = {
  type: 'checkpoint_build_response';
  id: string;
  payload: BuildTheResponseConfig;
};

export type CircleCategoryScreen = {
  type: 'checkpoint_circle_category';
  id: string;
  payload: CircleTheCategoryConfig;
};

export type RankPriorityScreen = {
  type: 'checkpoint_rank_priority';
  id: string;
  payload: RankByPriorityConfig;
};

export type McqScreen = {
  type: 'checkpoint_mcq';
  id: string;
  payload: McqConfig;
};

export type TrueFalseScreen = {
  type: 'checkpoint_true_false';
  id: string;
  payload: TrueFalseConfig;
};

export type TypeAnswerScreen = {
  type: 'checkpoint_type_answer';
  id: string;
  payload: TypeAnswerConfig;
};

export type CheckpointScreen =
  | FillBlankScreen
  | TrafficLightScreen
  | PredictRevealScreen
  | TuneTheLineScreen
  | BuildResponseScreen
  | CircleCategoryScreen
  | RankPriorityScreen
  | McqScreen
  | TrueFalseScreen
  | TypeAnswerScreen;
