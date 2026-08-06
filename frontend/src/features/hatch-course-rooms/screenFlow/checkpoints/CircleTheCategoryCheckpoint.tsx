'use client';

import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { CircleCategoryScreen } from './checkpointTypes';
import { CHECKPOINT_MOTION, settleTransition, shakeTransition } from './checkpointMotion';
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
  cpSurface,
} from './checkpointUi';

export interface CircleTheCategoryCheckpointProps {
  screen: CircleCategoryScreen;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
}

export function CircleTheCategoryCheckpoint({
  screen,
  onComplete,
  variant = 'learner',
  moduleId,
}: CircleTheCategoryCheckpointProps) {
  const config = screen.payload;
  const categories = Array.isArray(config.categories) ? config.categories.filter(Boolean) : [];
  const [picked, setPicked] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  if (variant === 'admin') {
    return (
      <CheckpointShell title="Checkpoint · Circle the category" moduleId={moduleId} status="idle" {...checkpointCoachProps(screen, variant)}>
        <p className="text-sm text-[color:var(--t2)]">Preview — interaction disabled.</p>
        <p className="mt-3 text-sm text-[color:var(--t1)]">“{config.buyerLine}”</p>
        <p className="mt-2 text-xs text-[color:var(--t2)]">{categories.join(' · ')}</p>
      </CheckpointShell>
    );
  }

  if (categories.length < 3 || !config.buyerLine) {
    return (
      <CheckpointShell title="Checkpoint · Circle the category" moduleId={moduleId} status="idle" {...checkpointCoachProps(screen, variant)}>
        <p className="text-sm text-[color:var(--t2)]">This checkpoint is missing category data.</p>
      </CheckpointShell>
    );
  }

  function choose(cat: string) {
    if (doneRef.current) return;
    setPicked(cat);
    if (cat === config.correct) {
      setNudge(null);
      doneRef.current = true;
      pulseCheckpointOutcome(setStatus, 'correct');
      onComplete();
    } else {
      setNudge(pickCheckpointRetryNudge('category'));
      pulseCheckpointOutcome(setStatus, 'wrong');
    }
  }

  return (
    <CheckpointShell
      title="Checkpoint · Circle the category"
      moduleId={moduleId}
      status={status}
      nudge={nudge}
      successMessage={`Right — that's a ${config.correct.toLowerCase()} signal.`}
      {...checkpointCoachProps(screen, variant, 'Tap the category that fits.')}
    >
      <p className="text-sm text-[color:var(--t2)]">
        Which category best fits this buyer line?
      </p>

      <blockquote
        className={cn(
          'mt-5 px-5 py-4 text-[1.05rem] leading-[1.7] text-[color:var(--t1)] sm:text-[1.125rem]',
          cpSurface,
        )}
      >
        “{config.buyerLine}”
      </blockquote>

      <div className="mt-6 flex flex-wrap gap-2.5">
        {categories.map((cat) => {
          const isCorrect = picked === cat && status === 'correct';
          return (
            <motion.button
              key={cat}
              type="button"
              disabled={status === 'correct'}
              onClick={() => choose(cat)}
              animate={
                isCorrect
                  ? { scale: [1, CHECKPOINT_MOTION.settleScale, 1] }
                  : picked === cat && status === 'wrong'
                    ? { x: [0, -3, 3, -2, 0] }
                    : { scale: 1, x: 0 }
              }
              transition={isCorrect ? settleTransition : shakeTransition}
              className={cn(
                cpChipBase,
                isCorrect && cpChipCorrect,
                picked === cat && status === 'wrong' && cpChipWrong,
                picked !== cat && cpChipIdle,
                status === 'correct' && picked !== cat && cpChipMuted,
              )}
            >
              {cat}
            </motion.button>
          );
        })}
      </div>
    </CheckpointShell>
  );
}
