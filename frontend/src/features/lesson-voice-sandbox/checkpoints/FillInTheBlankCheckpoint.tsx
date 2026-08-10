'use client';

import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { FillInTheBlankConfig } from '../sandboxCheckpoints';
import { SANDBOX_MOTION, settleTransition } from '../sandboxMotion';
import { pickSandboxRetryNudge } from '../sandboxRetryFeedback';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

const fontApp = 'var(--font-app)';

export interface FillInTheBlankCheckpointProps {
  config: FillInTheBlankConfig;
  onComplete: () => void;
  onOutcome?: (result: 'correct' | 'wrong') => void;
  variant?: 'learner' | 'admin';
}

export function FillInTheBlankCheckpoint({
  config,
  onComplete,
  onOutcome,
  variant = 'learner',
}: FillInTheBlankCheckpointProps) {
  const [filled, setFilled] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  if (variant === 'admin') return null;

  function choose(option: string) {
    if (doneRef.current) return;
    setFilled(option);
    if (option === config.correct) {
      setStatus('correct');
      setNudge(null);
      doneRef.current = true;
      onOutcome?.('correct');
      onComplete();
    } else {
      setStatus('wrong');
      onOutcome?.('wrong');
      setNudge(pickSandboxRetryNudge('tap'));
    }
  }

  const display = config.sentence.includes('___')
    ? config.sentence
    : `${config.sentence} ___`;

  const parts = display.split('___');

  return (
    <SandboxCheckpointShell title="Checkpoint · Fill in the blank">
      <p className="text-sm font-medium text-[color:var(--t1)]" style={{ fontFamily: fontApp }}>
        Tap the phrase that belongs in the blank.
      </p>

      <p
        className="mt-4 text-[15px] leading-relaxed text-[color:var(--t1)]"
        style={{ fontFamily: fontApp }}
      >
        {parts[0]}
        <span
          className={cn(
            'mx-1 inline-block min-w-[5.5rem] rounded-md border px-2 py-0.5 text-center font-semibold align-baseline transition-colors duration-200',
            status === 'correct' &&
              'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))] text-[color:var(--t1)]',
            status === 'wrong' &&
              'border-[color:var(--ab)] bg-[color:var(--at)] text-[color:var(--t1)]',
            status === 'idle' &&
              'border-dashed border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)]',
          )}
        >
          {filled ?? '____'}
        </span>
        {parts.slice(1).join('___')}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {config.options.map((option) => {
          const isCorrectPick = filled === option && status === 'correct';
          return (
            <motion.button
              key={option}
              type="button"
              disabled={status === 'correct'}
              onClick={() => choose(option)}
              animate={
                isCorrectPick
                  ? { scale: [1, SANDBOX_MOTION.settleScale, 1] }
                  : { scale: 1 }
              }
              transition={settleTransition}
              className={cn(
                'rounded-full border px-4 py-2 text-sm font-medium transition-colors duration-200',
                'enabled:hover:border-[color:var(--bb)] enabled:hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]',
                'disabled:cursor-default',
                isCorrectPick &&
                  'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))]',
                filled === option &&
                  status === 'wrong' &&
                  'border-[color:var(--ab)] bg-[color:var(--at)]',
                filled !== option &&
                  'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
                status === 'correct' && filled !== option && 'opacity-45',
              )}
            >
              {option}
            </motion.button>
          );
        })}
      </div>

      {status === 'wrong' && nudge ? (
        <p className="mt-2 text-sm text-[color:var(--a)]">{nudge}</p>
      ) : null}
      {status === 'correct' ? (
        <p className="mt-2 text-sm text-[color:var(--blue)]">Nice — that&apos;s the reframe.</p>
      ) : null}
    </SandboxCheckpointShell>
  );
}
