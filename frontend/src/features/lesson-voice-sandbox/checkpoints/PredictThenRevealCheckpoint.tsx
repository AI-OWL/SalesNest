'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { PredictThenRevealConfig } from '../sandboxCheckpoints';
import { SANDBOX_MOTION, settleTransition } from '../sandboxMotion';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

const fontApp = 'var(--font-app)';

export interface PredictThenRevealCheckpointProps {
  config: PredictThenRevealConfig;
  onComplete: () => void;
  onOutcome?: (result: 'correct' | 'wrong') => void;
  variant?: 'learner' | 'admin';
}

export function PredictThenRevealCheckpoint({
  config,
  onComplete,
  onOutcome,
  variant = 'learner',
}: PredictThenRevealCheckpointProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const [showReveal, setShowReveal] = useState(false);
  const doneRef = useRef(false);

  useEffect(() => {
    if (picked == null) return;
    setShowReveal(false);
    const t = window.setTimeout(() => setShowReveal(true), SANDBOX_MOTION.revealPauseMs);
    return () => window.clearTimeout(t);
  }, [picked]);

  useEffect(() => {
    if (!showReveal || picked == null) return;
    onOutcome?.(picked === config.correctIndex ? 'correct' : 'wrong');
  }, [showReveal, picked, config.correctIndex, onOutcome]);

  if (variant === 'admin') return null;

  function choose(index: number) {
    if (doneRef.current) return;
    doneRef.current = true;
    setPicked(index);
    onComplete();
  }

  const locked = picked != null;
  const correct = picked === config.correctIndex;

  return (
    <SandboxCheckpointShell title="Checkpoint · Predict then reveal">
      <p className="text-sm font-medium text-[color:var(--t1)]" style={{ fontFamily: fontApp }}>
        {config.question}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {config.options.map((option, i) => {
          const isPick = picked === i;
          return (
            <motion.button
              key={option}
              type="button"
              disabled={locked}
              onClick={() => choose(i)}
              animate={
                isPick && correct
                  ? { scale: [1, SANDBOX_MOTION.settleScale, 1] }
                  : { scale: 1 }
              }
              transition={settleTransition}
              className={cn(
                'rounded-full border px-4 py-2 text-sm font-medium transition-colors duration-200',
                'enabled:hover:border-[color:var(--bb)] enabled:hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]',
                'disabled:cursor-default',
                isPick &&
                  correct &&
                  'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))]',
                isPick &&
                  !correct &&
                  'border-[color:var(--ab)] bg-[color:var(--at)]',
                !isPick &&
                  'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
                locked && !isPick && 'opacity-45',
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
              'mt-4 rounded-lg border px-3 py-3 text-sm leading-relaxed',
              correct
                ? 'border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))] text-[color:var(--t1)]'
                : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
            )}
          >
            <p className="font-semibold text-[color:var(--blue)]">
              {correct ? 'Right —' : 'Actually —'}
            </p>
            <p className="mt-1">{config.reveal}</p>
          </motion.div>
        ) : locked ? (
          <motion.p
            key="thinking"
            className="mt-3 text-sm text-[color:var(--t2)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.7 }}
            exit={{ opacity: 0 }}
          >
            …
          </motion.p>
        ) : (
          <motion.p
            key="hint"
            className="mt-3 text-sm text-[color:var(--t2)]"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            Make a guess — then we&apos;ll show the answer.
          </motion.p>
        )}
      </AnimatePresence>
    </SandboxCheckpointShell>
  );
}
