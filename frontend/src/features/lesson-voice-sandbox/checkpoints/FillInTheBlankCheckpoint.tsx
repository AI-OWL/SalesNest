'use client';

import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { FillInTheBlankConfig } from '../sandboxCheckpoints';
import { prepareFillBlankSentence } from '@/features/hatch-course-rooms/screenFlow/checkpoints/fillBlankSentence';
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
  const { parts, answers } = useMemo(
    () => prepareFillBlankSentence(config.sentence, config.correct),
    [config.sentence, config.correct],
  );
  const blankCount = answers.length;
  const [filled, setFilled] = useState<(string | null)[]>(() => Array(blankCount).fill(null));
  const [activeBlank, setActiveBlank] = useState(0);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  if (variant === 'admin') return null;

  function choose(option: string) {
    if (doneRef.current) return;
    const idx = activeBlank;
    const next = filled.map((v, i) => (i === idx ? option : v));
    setFilled(next);
    const nextEmpty = next.findIndex((v, i) => i !== idx && v == null);
    if (nextEmpty >= 0) setActiveBlank(nextEmpty);

    const complete = next.every((v, i) => v === answers[i]);
    if (complete) {
      setStatus('correct');
      setNudge(null);
      doneRef.current = true;
      onOutcome?.('correct');
      onComplete();
      return;
    }
    if (next.every((v) => v != null)) {
      setStatus('wrong');
      onOutcome?.('wrong');
      setNudge(pickSandboxRetryNudge('tap'));
    } else {
      setStatus('idle');
      setNudge(null);
    }
  }

  const prompt =
    blankCount > 1
      ? 'Tap a blank, then tap the phrase that belongs there.'
      : 'Tap the phrase that belongs in the blank.';

  return (
    <SandboxCheckpointShell title="Checkpoint · Fill in the blank">
      <p className="text-sm font-medium text-[color:var(--t1)]" style={{ fontFamily: fontApp }}>
        {prompt}
      </p>

      <p
        className="mt-4 text-sn-base leading-relaxed text-[color:var(--t1)]"
        style={{ fontFamily: fontApp }}
      >
        {parts.map((chunk, i) => (
          <span key={`seg-${i}`}>
            {chunk}
            {i < blankCount ? (
              <button
                type="button"
                disabled={status === 'correct'}
                onClick={() => setActiveBlank(i)}
                className={cn(
                  'mx-1 inline-block min-w-[5.5rem] rounded-md border px-2 py-0.5 text-center font-semibold align-baseline transition-colors duration-200',
                  status === 'correct' &&
                    'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))] text-[color:var(--t1)]',
                  status === 'wrong' &&
                    filled[i] &&
                    'border-[color:var(--ab)] bg-[color:var(--at)] text-[color:var(--t1)]',
                  status !== 'correct' &&
                    (activeBlank === i
                      ? 'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))] text-[color:var(--t1)]'
                      : 'border-dashed border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)]'),
                )}
              >
                {filled[i] ?? '____'}
              </button>
            ) : null}
          </span>
        ))}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {config.options.map((option, optionIndex) => {
          const usedAt = filled.indexOf(option);
          const isCorrectPick = status === 'correct' && usedAt >= 0;
          return (
            <motion.button
              key={`${option}-${optionIndex}`}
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
                usedAt >= 0 &&
                  status === 'wrong' &&
                  'border-[color:var(--ab)] bg-[color:var(--at)]',
                usedAt < 0 &&
                  'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
                status === 'correct' && usedAt < 0 && 'opacity-45',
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
