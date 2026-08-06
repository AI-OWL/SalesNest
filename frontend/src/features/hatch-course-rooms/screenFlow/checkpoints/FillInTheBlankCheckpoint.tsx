'use client';

import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { FillBlankScreen } from './checkpointTypes';
import { CHECKPOINT_MOTION, settleTransition } from './checkpointMotion';
import { pickCheckpointRetryNudge } from './checkpointRetryFeedback';
import { CheckpointShell } from './CheckpointShell';
import { checkpointCoachProps } from './checkpointCoachProps';
import { pulseCheckpointOutcome } from './pulseCheckpointOutcome';
import {
  cpChipBase,
  cpChipCorrect,
  cpChipIdle,
  cpChipMuted,
  cpChipWrong,
} from './checkpointUi';

const fontApp = 'var(--font-app)';

export interface FillInTheBlankCheckpointProps {
  screen: FillBlankScreen;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
}

export function FillInTheBlankCheckpoint({
  screen,
  onComplete,
  variant = 'learner',
  moduleId,
}: FillInTheBlankCheckpointProps) {
  const config = screen.payload;
  const [filled, setFilled] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  const options = Array.isArray(config?.options) ? config.options : [];
  const sentence = typeof config?.sentence === 'string' ? config.sentence : '';
  const correct = typeof config?.correct === 'string' ? config.correct : '';

  if (!sentence || options.length < 2 || !correct) {
    return (
      <CheckpointShell title="Checkpoint · Fill in the blank" moduleId={moduleId} status="idle" {...checkpointCoachProps(screen, variant)}>
        <p className="text-sm text-[color:var(--t2)]">
          This checkpoint is missing its sentence or options.
        </p>
      </CheckpointShell>
    );
  }

  if (variant === 'admin') {
    return (
      <CheckpointShell title="Checkpoint · Fill in the blank" moduleId={moduleId} status="idle" {...checkpointCoachProps(screen, variant)}>
        <p className="text-sm text-[color:var(--t2)]">Preview — interaction disabled.</p>
        <p className="mt-3 text-[15px] text-[color:var(--t1)]">{sentence}</p>
        <p className="mt-2 text-xs text-[color:var(--t2)]">
          Options: {options.join(' · ')}
        </p>
      </CheckpointShell>
    );
  }

  function choose(option: string) {
    if (doneRef.current) return;
    setFilled(option);
    if (option === correct) {
      setNudge(null);
      doneRef.current = true;
      pulseCheckpointOutcome(setStatus, 'correct');
      onComplete();
    } else {
      setNudge(pickCheckpointRetryNudge('tap'));
      pulseCheckpointOutcome(setStatus, 'wrong');
    }
  }

  const display = sentence.includes('___') ? sentence : `${sentence} ___`;
  const parts = display.split('___');

  return (
    <CheckpointShell
      title="Checkpoint · Fill in the blank"
      moduleId={moduleId}
      status={status}
      nudge={nudge}
      successMessage="Nice — that lands."
      {...checkpointCoachProps(screen, variant, 'Tap the phrase that belongs in the blank.')}
    >
      <p className="text-sm text-[color:var(--t2)]" style={{ fontFamily: fontApp }}>
        Tap the phrase that belongs in the blank.
      </p>

      <p
        className="mt-5 text-[1.05rem] leading-[1.7] text-[color:var(--t1)] sm:text-[1.125rem]"
        style={{ fontFamily: fontApp }}
      >
        {parts[0]}
        <span
          className={cn(
            'mx-1 inline-block min-w-[5.5rem] rounded-lg border px-2.5 py-0.5 text-center font-semibold align-baseline transition-colors duration-200',
            status === 'correct' && cpChipCorrect,
            status === 'wrong' && cpChipWrong,
            status === 'idle' &&
              'border-dashed border-[color:var(--line2)] bg-transparent text-[color:var(--t2)]',
          )}
        >
          {filled ?? '____'}
        </span>
        {parts.slice(1).join('___')}
      </p>

      <div className="mt-6 flex flex-wrap gap-2.5">
        {options.map((option) => {
          const isCorrectPick = filled === option && status === 'correct';
          return (
            <motion.button
              key={option}
              type="button"
              disabled={status === 'correct'}
              onClick={() => choose(option)}
              animate={
                isCorrectPick
                  ? { scale: [1, CHECKPOINT_MOTION.settleScale, 1] }
                  : { scale: 1 }
              }
              transition={settleTransition}
              className={cn(
                cpChipBase,
                isCorrectPick && cpChipCorrect,
                filled === option && status === 'wrong' && cpChipWrong,
                filled !== option && cpChipIdle,
                status === 'correct' && filled !== option && cpChipMuted,
              )}
            >
              {option}
            </motion.button>
          );
        })}
      </div>
    </CheckpointShell>
  );
}
