'use client';

import { useMemo, type ReactNode } from 'react';
import type { CheckpointBlockType, CheckpointScreen } from './checkpointTypes';
import {
  CHECKPOINT_QUESTION_TYPE_LABELS,
  explanationOf,
  toCheckpointConfig,
  type CheckpointQuestionResult,
  type CheckpointQuestionVariant,
  type CheckpointQuestionVariantByType,
} from './checkpointQuestionContract';
import { FillInTheBlankCheckpoint } from './FillInTheBlankCheckpoint';
import { TrafficLightCheckpoint } from './TrafficLightCheckpoint';
import { PredictThenRevealCheckpoint } from './PredictThenRevealCheckpoint';
import { TuneTheLineCheckpoint } from './TuneTheLineCheckpoint';
import { BuildTheResponseCheckpoint } from './BuildTheResponseCheckpoint';
import { CircleTheCategoryCheckpoint } from './CircleTheCategoryCheckpoint';
import { RankByPriorityCheckpoint } from './RankByPriorityCheckpoint';
import { McqCheckpoint } from './McqCheckpoint';
import { TrueFalseCheckpoint } from './TrueFalseCheckpoint';
import { TypeAnswerCheckpoint } from './TypeAnswerCheckpoint';

export type CheckpointQuestionPlayerProps<T extends CheckpointBlockType = CheckpointBlockType> = {
  type: T;
  /** Current primary or alternate variant (includes explanation). */
  variant: CheckpointQuestionVariantByType[T];
  /**
   * Remount key — parent should change this when swapping to an alternate
   * so interaction state resets cleanly.
   */
  attemptKey: string;
  onCorrect: () => void;
  onIncorrect: (result: CheckpointQuestionResult) => void;
  /** Compact modal chrome (default). */
  mode?: 'embedded' | 'screen';
  className?: string;
};

function asScreen<T extends CheckpointBlockType>(
  type: T,
  payload: CheckpointQuestionVariantByType[T],
  attemptKey: string,
): CheckpointScreen {
  const config = toCheckpointConfig(payload as CheckpointQuestionVariant);
  return {
    type,
    id: `question-player:${type}:${attemptKey}`,
    payload: config,
  } as CheckpointScreen;
}

/**
 * Thin typed-question player for Feature 1 modal / sequential sessions.
 * Reuses existing checkpoint interactions without CheckpointShell
 * coach/XP chrome (mode="embedded").
 *
 * All CheckpointBlockType values are handled in the switch — no special cases.
 */
export function CheckpointQuestionPlayer<T extends CheckpointBlockType>({
  type,
  variant,
  attemptKey,
  onCorrect,
  onIncorrect,
  mode = 'embedded',
  className,
}: CheckpointQuestionPlayerProps<T>) {
  const explanation = explanationOf(variant as CheckpointQuestionVariant);
  const screen = useMemo(
    () => asScreen(type, variant, attemptKey),
    [type, variant, attemptKey],
  );

  const common = {
    mode,
    explanation,
    onComplete: onCorrect,
    onIncorrect,
    variant: 'learner' as const,
  };

  let body: ReactNode;
  switch (type) {
    case 'checkpoint_fill_blank':
      body = (
        <FillInTheBlankCheckpoint
          key={attemptKey}
          screen={screen as Extract<CheckpointScreen, { type: 'checkpoint_fill_blank' }>}
          {...common}
        />
      );
      break;
    case 'checkpoint_traffic_light':
      body = (
        <TrafficLightCheckpoint
          key={attemptKey}
          screen={screen as Extract<CheckpointScreen, { type: 'checkpoint_traffic_light' }>}
          {...common}
        />
      );
      break;
    case 'checkpoint_predict_reveal':
      body = (
        <PredictThenRevealCheckpoint
          key={attemptKey}
          screen={screen as Extract<CheckpointScreen, { type: 'checkpoint_predict_reveal' }>}
          {...common}
        />
      );
      break;
    case 'checkpoint_tune_the_line':
      body = (
        <TuneTheLineCheckpoint
          key={attemptKey}
          screen={screen as Extract<CheckpointScreen, { type: 'checkpoint_tune_the_line' }>}
          {...common}
        />
      );
      break;
    case 'checkpoint_build_response':
      body = (
        <BuildTheResponseCheckpoint
          key={attemptKey}
          screen={screen as Extract<CheckpointScreen, { type: 'checkpoint_build_response' }>}
          {...common}
        />
      );
      break;
    case 'checkpoint_circle_category':
      body = (
        <CircleTheCategoryCheckpoint
          key={attemptKey}
          screen={screen as Extract<CheckpointScreen, { type: 'checkpoint_circle_category' }>}
          {...common}
        />
      );
      break;
    case 'checkpoint_rank_priority':
      body = (
        <RankByPriorityCheckpoint
          key={attemptKey}
          screen={screen as Extract<CheckpointScreen, { type: 'checkpoint_rank_priority' }>}
          {...common}
        />
      );
      break;
    case 'checkpoint_mcq':
      body = (
        <McqCheckpoint
          key={attemptKey}
          screen={screen as Extract<CheckpointScreen, { type: 'checkpoint_mcq' }>}
          {...common}
        />
      );
      break;
    case 'checkpoint_true_false':
      body = (
        <TrueFalseCheckpoint
          key={attemptKey}
          screen={screen as Extract<CheckpointScreen, { type: 'checkpoint_true_false' }>}
          {...common}
        />
      );
      break;
    case 'checkpoint_type_answer':
      body = (
        <TypeAnswerCheckpoint
          key={attemptKey}
          screen={screen as Extract<CheckpointScreen, { type: 'checkpoint_type_answer' }>}
          {...common}
        />
      );
      break;
    default: {
      const _exhaustive: never = type;
      void _exhaustive;
      body = (
        <p className="text-sm text-[color:var(--t2)]">Unsupported checkpoint type.</p>
      );
    }
  }

  return (
    <div className={className} data-checkpoint-question-player={type}>
      <div className="mb-3.5">
        <span
          className={
            'inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] ' +
            'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))] text-[color:var(--blue)] ' +
            'ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))]'
          }
        >
          {CHECKPOINT_QUESTION_TYPE_LABELS[type]}
        </span>
      </div>
      {body}
    </div>
  );
}
