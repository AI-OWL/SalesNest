'use client';

import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { TrueFalseScreen } from './checkpointTypes';
import { CHECKPOINT_MOTION, settleTransition, shakeTransition } from './checkpointMotion';
import { pickCheckpointRetryNudge } from './checkpointRetryFeedback';
import { CheckpointChrome } from './CheckpointChrome';
import { checkpointCoachProps } from './checkpointCoachProps';
import { pulseCheckpointOutcome } from './pulseCheckpointOutcome';
import type { CheckpointInteractionProps } from './checkpointInteractionProps';
import {
  cpChipBase,
  cpChipCorrect,
  cpChipIdle,
  cpChipMuted,
  cpChipWrong,
  cpSurface,
} from './checkpointUi';

export interface TrueFalseCheckpointProps extends CheckpointInteractionProps {
  screen: TrueFalseScreen;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
}

function asBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const low = value.trim().toLowerCase();
    if (low === 'true' || low === '1' || low === 'yes') return true;
    if (low === 'false' || low === '0' || low === 'no') return false;
  }
  return Boolean(value);
}

export function TrueFalseCheckpoint({
  screen,
  onComplete,
  variant = 'learner',
  moduleId,
  mode = 'screen',
  onIncorrect,
  explanation,
}: TrueFalseCheckpointProps) {
  const config = screen.payload;
  const correct = asBool(config.correct);
  const [picked, setPicked] = useState<boolean | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  const teach =
    (typeof explanation === 'string' && explanation.trim()) ||
    (typeof (config as { explanation?: string }).explanation === 'string'
      ? String((config as { explanation?: string }).explanation).trim()
      : '');

  if (!config.statement) {
    return (
      <CheckpointChrome
        mode={mode}
        title="Checkpoint · True or false"
        moduleId={moduleId}
        status="idle"
        coach={checkpointCoachProps(screen, variant)}
      >
        <p className="text-sm text-[color:var(--t2)]">This checkpoint is missing a statement.</p>
      </CheckpointChrome>
    );
  }

  function choose(value: boolean) {
    if (doneRef.current) return;
    setPicked(value);
    if (value === correct) {
      setNudge(null);
      doneRef.current = true;
      pulseCheckpointOutcome(setStatus, 'correct');
      onComplete();
    } else {
      const nextNudge = pickCheckpointRetryNudge('trueFalse');
      setNudge(nextNudge);
      pulseCheckpointOutcome(setStatus, 'wrong');
      onIncorrect?.({
        correct: false,
        explanation: teach,
        nudge: nextNudge,
      });
    }
  }

  const choices: { label: string; value: boolean }[] = [
    { label: 'True', value: true },
    { label: 'False', value: false },
  ];

  return (
    <CheckpointChrome
      mode={mode}
      title="Checkpoint · True or false"
      moduleId={moduleId}
      status={status}
      nudge={nudge}
      successMessage={correct ? 'True — that holds.' : 'False — that claim does not hold.'}
      coach={checkpointCoachProps(screen, variant, 'Is this statement true or false?')}
    >
      <blockquote
        className={cn(
          'px-5 py-4 text-[1.05rem] leading-[1.7] text-[color:var(--t1)] sm:text-[1.125rem]',
          cpSurface,
        )}
      >
        {config.statement}
      </blockquote>

      <div className="mt-6 flex flex-wrap gap-2.5">
        {choices.map(({ label, value }) => {
          const isCorrect = picked === value && status === 'correct';
          return (
            <motion.button
              key={label}
              type="button"
              disabled={status === 'correct'}
              onClick={() => choose(value)}
              animate={
                isCorrect
                  ? { scale: [1, CHECKPOINT_MOTION.settleScale, 1] }
                  : picked === value && status === 'wrong'
                    ? { x: [0, -3, 3, -2, 0] }
                    : { scale: 1, x: 0 }
              }
              transition={isCorrect ? settleTransition : shakeTransition}
              className={cn(
                cpChipBase,
                'min-w-[7rem]',
                isCorrect && cpChipCorrect,
                picked === value && status === 'wrong' && cpChipWrong,
                picked !== value && cpChipIdle,
                status === 'correct' && picked !== value && cpChipMuted,
              )}
            >
              {label}
            </motion.button>
          );
        })}
      </div>
    </CheckpointChrome>
  );
}
