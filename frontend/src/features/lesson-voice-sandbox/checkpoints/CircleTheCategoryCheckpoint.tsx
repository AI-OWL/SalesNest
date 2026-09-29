'use client';

import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { CircleTheCategoryConfig } from '../sandboxCheckpoints';
import { SANDBOX_MOTION, settleTransition } from '../sandboxMotion';
import { pickSandboxRetryNudge } from '../sandboxRetryFeedback';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

export interface CircleTheCategoryCheckpointProps {
  config: CircleTheCategoryConfig;
  onComplete: () => void;
  onOutcome?: (result: 'correct' | 'wrong') => void;
  variant?: 'learner' | 'admin';
}

export function CircleTheCategoryCheckpoint({
  config,
  onComplete,
  onOutcome,
  variant = 'learner',
}: CircleTheCategoryCheckpointProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  if (variant === 'admin') return null;

  function choose(cat: string) {
    if (doneRef.current) return;
    setPicked(cat);
    if (cat === config.correct) {
      setStatus('correct');
      setNudge(null);
      doneRef.current = true;
      onOutcome?.('correct');
      onComplete();
    } else {
      setStatus('wrong');
      onOutcome?.('wrong');
      setNudge(pickSandboxRetryNudge('category'));
    }
  }

  return (
    <SandboxCheckpointShell title="Checkpoint · Circle the category">
      <p className="text-sm font-medium text-[color:var(--t1)]">
        Which category best fits this buyer line?
      </p>

      <blockquote
        className={cn(
          'mt-4 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3',
          'text-sn-base leading-relaxed text-[color:var(--t1)]',
        )}
      >
        “{config.buyerLine}”
      </blockquote>

      <div className="mt-4 flex flex-wrap gap-2">
        {config.categories.map((cat) => {
          const isCorrect = picked === cat && status === 'correct';
          return (
            <motion.button
              key={cat}
              type="button"
              disabled={status === 'correct'}
              onClick={() => choose(cat)}
              animate={
                isCorrect
                  ? { scale: [1, SANDBOX_MOTION.settleScale, 1] }
                  : picked === cat && status === 'wrong'
                    ? { x: [0, -3, 3, -2, 0] }
                    : { scale: 1, x: 0 }
              }
              transition={
                isCorrect
                  ? settleTransition
                  : { duration: SANDBOX_MOTION.shakeDuration, ease: 'easeInOut' }
              }
              className={cn(
                'rounded-full border px-4 py-2 text-sm font-medium transition-colors duration-200',
                'enabled:hover:border-[color:var(--bb)] enabled:hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]',
                'disabled:cursor-default',
                isCorrect &&
                  'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))]',
                picked === cat &&
                  status === 'wrong' &&
                  'border-[color:var(--ab)] bg-[color:var(--at)]',
                picked !== cat &&
                  'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
                status === 'correct' && picked !== cat && 'opacity-45',
              )}
            >
              {cat}
            </motion.button>
          );
        })}
      </div>

      {status === 'wrong' && nudge ? (
        <p className="mt-3 text-sm text-[color:var(--a)]">{nudge}</p>
      ) : null}
      {status === 'correct' ? (
        <p className="mt-3 text-sm text-[color:var(--blue)]">
          Right — that&apos;s a {config.correct.toLowerCase()} signal.
        </p>
      ) : null}
    </SandboxCheckpointShell>
  );
}
