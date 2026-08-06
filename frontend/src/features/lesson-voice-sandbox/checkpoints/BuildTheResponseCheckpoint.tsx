'use client';

import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { BuildTheResponseConfig } from '../sandboxCheckpoints';
import { SANDBOX_MOTION, settleTransition } from '../sandboxMotion';
import { pickSandboxRetryNudge } from '../sandboxRetryFeedback';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

export interface BuildTheResponseCheckpointProps {
  config: BuildTheResponseConfig;
  onComplete: () => void;
  onOutcome?: (result: 'correct' | 'wrong') => void;
  variant?: 'learner' | 'admin';
}

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function BuildTheResponseCheckpoint({
  config,
  onComplete,
  onOutcome,
  variant = 'learner',
}: BuildTheResponseCheckpointProps) {
  const chipsKey = config.chips.join('\0');
  const correct = useMemo(() => config.chips.filter(Boolean), [chipsKey]);
  const poolOrder = useMemo(
    () => shuffle(correct.map((_, i) => i)),
    [chipsKey, correct],
  );
  const [built, setBuilt] = useState<number[]>([]);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  if (variant === 'admin') return null;
  if (correct.length < 2) return null;

  const used = new Set(built);
  const remaining = poolOrder.filter((i) => !used.has(i));

  function tap(chipIndex: number) {
    if (doneRef.current) return;
    const next = [...built, chipIndex];
    const expected = next.length - 1;
    if (chipIndex !== expected) {
      setStatus('wrong');
      onOutcome?.('wrong');
      setNudge(pickSandboxRetryNudge('build-order'));
      setBuilt([]);
      return;
    }
    setBuilt(next);
    setStatus('idle');
    setNudge(null);
    if (next.length === correct.length) {
      doneRef.current = true;
      setStatus('correct');
      onOutcome?.('correct');
      onComplete();
    }
  }

  return (
    <SandboxCheckpointShell title="Checkpoint · Build the response">
      <p className="text-sm font-medium text-[color:var(--t1)]">
        {config.prompt ?? 'Tap the phrase chips in order to build the full reply.'}
      </p>

      <motion.div
        className={cn(
          'mt-4 min-h-[3.5rem] rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-3',
          'text-[15px] leading-relaxed text-[color:var(--t1)]',
          status === 'correct' &&
            'border-solid border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))]',
        )}
        animate={
          status === 'correct'
            ? { scale: [1, SANDBOX_MOTION.settleScale, 1] }
            : { scale: 1 }
        }
        transition={settleTransition}
      >
        {built.length === 0 ? (
          <span className="text-[color:var(--t2)]">Your response will assemble here…</span>
        ) : (
          built.map((i) => correct[i]).join(' ')
        )}
      </motion.div>

      <div className="mt-4 flex flex-wrap gap-2">
        {remaining.map((chipIndex) => (
          <motion.button
            key={chipIndex}
            type="button"
            disabled={status === 'correct'}
            onClick={() => tap(chipIndex)}
            layout
            whileTap={{ scale: 0.97 }}
            className={cn(
              'rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-2 text-sm font-medium text-[color:var(--t1)]',
              'enabled:hover:border-[color:var(--bb)] enabled:hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s1))]',
              'disabled:cursor-default',
            )}
          >
            {correct[chipIndex]}
          </motion.button>
        ))}
      </div>

      {status === 'wrong' && nudge ? (
        <motion.p
          className="mt-3 text-sm text-[color:var(--a)]"
          initial={{ opacity: 0, x: -4 }}
          animate={{ opacity: 1, x: [0, -3, 3, -2, 0] }}
          transition={{ duration: 0.32 }}
        >
          {nudge}
        </motion.p>
      ) : null}
      {status === 'correct' ? (
        <p className="mt-3 text-sm text-[color:var(--blue)]">Full reply assembled — solid sequence.</p>
      ) : null}
    </SandboxCheckpointShell>
  );
}
