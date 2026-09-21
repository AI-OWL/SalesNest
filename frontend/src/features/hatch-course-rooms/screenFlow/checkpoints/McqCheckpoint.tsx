'use client';

import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { McqScreen } from './checkpointTypes';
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

export interface McqCheckpointProps extends CheckpointInteractionProps {
  screen: McqScreen;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
}

export function McqCheckpoint({
  screen,
  onComplete,
  variant = 'learner',
  moduleId,
  mode = 'screen',
  onIncorrect,
  explanation,
}: McqCheckpointProps) {
  const config = screen.payload;
  const options = Array.isArray(config.options) ? config.options.filter(Boolean) : [];
  const [picked, setPicked] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  const teach =
    (typeof explanation === 'string' && explanation.trim()) ||
    (typeof (config as { explanation?: string }).explanation === 'string'
      ? String((config as { explanation?: string }).explanation).trim()
      : '');

  if (options.length < 3 || !config.question) {
    return (
      <CheckpointChrome
        mode={mode}
        title="Checkpoint · Multiple choice"
        moduleId={moduleId}
        status="idle"
        coach={checkpointCoachProps(screen, variant)}
      >
        <p className="text-sm text-[color:var(--t2)]">This checkpoint is missing question data.</p>
      </CheckpointChrome>
    );
  }

  function choose(option: string) {
    if (doneRef.current) return;
    setPicked(option);
    if (option === config.correct) {
      setNudge(null);
      doneRef.current = true;
      pulseCheckpointOutcome(setStatus, 'correct');
      onComplete();
    } else {
      const nextNudge = pickCheckpointRetryNudge('mcq');
      setNudge(nextNudge);
      pulseCheckpointOutcome(setStatus, 'wrong');
      onIncorrect?.({
        correct: false,
        explanation: teach,
        nudge: nextNudge,
      });
    }
  }

  return (
    <CheckpointChrome
      mode={mode}
      title="Checkpoint · Multiple choice"
      moduleId={moduleId}
      status={status}
      nudge={nudge}
      successMessage="Right — that matches the lesson."
      coach={checkpointCoachProps(screen, variant, 'Pick the best answer.')}
    >
      <p
        className={cn(
          'px-5 py-4 text-[1.05rem] leading-[1.7] text-[color:var(--t1)] sm:text-[1.125rem]',
          cpSurface,
        )}
      >
        {config.question}
      </p>

      <div className="mt-6 flex flex-col gap-2.5">
        {options.map((option) => {
          const isCorrect = picked === option && status === 'correct';
          return (
            <motion.button
              key={option}
              type="button"
              disabled={status === 'correct'}
              onClick={() => choose(option)}
              animate={
                isCorrect
                  ? { scale: [1, CHECKPOINT_MOTION.settleScale, 1] }
                  : picked === option && status === 'wrong'
                    ? { x: [0, -3, 3, -2, 0] }
                    : { scale: 1, x: 0 }
              }
              transition={isCorrect ? settleTransition : shakeTransition}
              className={cn(
                cpChipBase,
                'w-full justify-start text-left',
                isCorrect && cpChipCorrect,
                picked === option && status === 'wrong' && cpChipWrong,
                picked !== option && cpChipIdle,
                status === 'correct' && picked !== option && cpChipMuted,
              )}
            >
              {option}
            </motion.button>
          );
        })}
      </div>
    </CheckpointChrome>
  );
}
