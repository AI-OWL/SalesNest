'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { PredictRevealScreen } from './checkpointTypes';
import { CHECKPOINT_MOTION, settleTransition } from './checkpointMotion';
import { CheckpointShell } from './CheckpointShell';
import { checkpointCoachProps } from './checkpointCoachProps';
import {
  cpChipBase,
  cpChipCorrect,
  cpChipIdle,
  cpChipMuted,
  cpChipWrong,
  cpSurface,
  cpSurfaceSuccess,
} from './checkpointUi';

const fontApp = 'var(--font-app)';

export interface PredictThenRevealCheckpointProps {
  screen: PredictRevealScreen;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
}

export function PredictThenRevealCheckpoint({
  screen,
  onComplete,
  variant = 'learner',
  moduleId,
}: PredictThenRevealCheckpointProps) {
  const config = screen.payload;
  const options = Array.isArray(config.options) ? config.options.slice(0, 2) : [];
  const [picked, setPicked] = useState<number | null>(null);
  const [showReveal, setShowReveal] = useState(false);
  const doneRef = useRef(false);
  const completedRef = useRef(false);

  useEffect(() => {
    if (picked == null) return;
    setShowReveal(false);
    const t = window.setTimeout(() => setShowReveal(true), CHECKPOINT_MOTION.revealPauseMs);
    return () => window.clearTimeout(t);
  }, [picked]);

  useEffect(() => {
    if (!showReveal || completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [showReveal, onComplete]);

  if (options.length < 2) {
    return (
      <CheckpointShell title="Checkpoint · Predict then reveal" moduleId={moduleId} status="idle" {...checkpointCoachProps(screen, variant)}>
        <p className="text-sm text-[color:var(--t2)]">This checkpoint is missing options.</p>
      </CheckpointShell>
    );
  }

  if (variant === 'admin') {
    return (
      <CheckpointShell title="Checkpoint · Predict then reveal" moduleId={moduleId} status="idle" {...checkpointCoachProps(screen, variant)}>
        <p className="text-sm text-[color:var(--t2)]">Preview — interaction disabled.</p>
        <p className="mt-3 text-sm font-medium text-[color:var(--t1)]">{config.question}</p>
        <p className="mt-2 text-xs text-[color:var(--t2)]">
          {options[0]} · {options[1]}
        </p>
      </CheckpointShell>
    );
  }

  function choose(index: number) {
    if (doneRef.current) return;
    doneRef.current = true;
    setPicked(index);
  }

  const locked = picked != null;
  const correct = picked === config.correctIndex;
  // Wrong must be 'wrong' (not 'done') so the mascot fires the wrong trigger.
  const shellStatus = showReveal ? (correct ? 'correct' : 'wrong') : 'idle';

  return (
    <CheckpointShell
      title="Checkpoint · Predict then reveal"
      moduleId={moduleId}
      status={shellStatus}
      {...checkpointCoachProps(screen, variant, 'Make your prediction, then check the reveal.')}
    >
      <p className="text-[1.05rem] font-medium leading-snug text-[color:var(--t1)] sm:text-[1.125rem]" style={{ fontFamily: fontApp }}>
        {config.question}
      </p>

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
        {options.map((option, i) => {
          const isPick = picked === i;
          return (
            <motion.button
              key={option}
              type="button"
              disabled={locked}
              onClick={() => choose(i)}
              animate={
                isPick && correct
                  ? { scale: [1, CHECKPOINT_MOTION.settleScale, 1] }
                  : { scale: 1 }
              }
              transition={settleTransition}
              className={cn(
                cpChipBase,
                'sm:min-w-[10rem]',
                isPick && correct && cpChipCorrect,
                isPick && !correct && cpChipWrong,
                !isPick && cpChipIdle,
                locked && !isPick && cpChipMuted,
              )}
            >
              {option}
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {showReveal ? (
          <motion.div
            key="reveal"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className={cn(
              'mt-6 px-4 py-4 text-sm leading-relaxed text-[color:var(--t1)]',
              cpSurface,
              correct && cpSurfaceSuccess,
            )}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t2)]">
              {correct ? 'Right' : 'Actually'}
            </p>
            <p className="mt-2">{config.reveal}</p>
          </motion.div>
        ) : locked ? (
          <motion.p
            key="thinking"
            className="mt-5 text-sm text-[color:var(--t2)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.7 }}
            exit={{ opacity: 0 }}
          >
            …
          </motion.p>
        ) : (
          <motion.p
            key="hint"
            className="mt-5 text-sm text-[color:var(--t2)]"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            Make a guess — then we&apos;ll show the answer.
          </motion.p>
        )}
      </AnimatePresence>
    </CheckpointShell>
  );
}
