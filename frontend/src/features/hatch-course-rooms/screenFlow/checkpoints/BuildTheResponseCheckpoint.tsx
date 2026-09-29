'use client';

import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { BuildResponseScreen } from './checkpointTypes';
import { CHECKPOINT_MOTION, settleTransition } from './checkpointMotion';
import { pickCheckpointRetryNudge } from './checkpointRetryFeedback';
import { CheckpointChrome } from './CheckpointChrome';
import { checkpointCoachProps } from './checkpointCoachProps';
import { pulseCheckpointOutcome } from './pulseCheckpointOutcome';
import type { CheckpointInteractionProps } from './checkpointInteractionProps';
import { cpChipBase, cpChipIdle, cpSurface, cpSurfaceSuccess } from './checkpointUi';

export interface BuildTheResponseCheckpointProps extends CheckpointInteractionProps {
  screen: BuildResponseScreen;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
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
  screen,
  onComplete,
  variant = 'learner',
  moduleId,
  mode = 'screen',
  onIncorrect,
  explanation,
}: BuildTheResponseCheckpointProps) {
  const config = screen.payload;
  const teach =
    (typeof explanation === 'string' && explanation.trim()) ||
    (typeof (config as { explanation?: string }).explanation === 'string'
      ? String((config as { explanation?: string }).explanation).trim()
      : '');
  const chipsKey = (config.chips ?? []).join('\0');
  const correct = useMemo(
    () => (Array.isArray(config.chips) ? config.chips.filter(Boolean) : []),
    // chipsKey captures content changes without depending on array identity
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
    [chipsKey],
  );
  const poolOrder = useMemo(
    () => shuffle(correct.map((_, i) => i)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
    [chipsKey, correct.length],
  );
  const [built, setBuilt] = useState<number[]>([]);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  if (correct.length < 2) {
    return (
      <CheckpointChrome
        mode={mode}
        title="Checkpoint · Build the response"
        moduleId={moduleId}
        status="idle"
        coach={checkpointCoachProps(screen, variant)}
      >
        <p className="text-sm text-[color:var(--t2)]">This checkpoint is missing reply chips.</p>
      </CheckpointChrome>
    );
  }

  const used = new Set(built);
  const remaining = poolOrder.filter((i) => !used.has(i));

  function tap(chipIndex: number) {
    if (doneRef.current) return;
    const next = [...built, chipIndex];
    const expected = next.length - 1;
    if (chipIndex !== expected) {
      const nextNudge = pickCheckpointRetryNudge('build-order');
      setNudge(nextNudge);
      pulseCheckpointOutcome(setStatus, 'wrong');
      setBuilt([]);
      onIncorrect?.({
        correct: false,
        explanation: teach,
        nudge: nextNudge,
      });
      return;
    }
    setBuilt(next);
    setStatus('idle');
    setNudge(null);
    if (next.length === correct.length) {
      doneRef.current = true;
      pulseCheckpointOutcome(setStatus, 'correct');
      onComplete();
    }
  }

  return (
    <CheckpointChrome
      mode={mode}
      title="Checkpoint · Build the response"
      moduleId={moduleId}
      status={status}
      nudge={nudge}
      successMessage="Full reply assembled — solid sequence."
      coach={checkpointCoachProps(screen, variant, 'Build the strongest response from the chips.')}
    >
      <p className="text-sm text-[color:var(--t2)]">
        {config.prompt ?? 'Tap the phrase chips in order to build the full reply.'}
      </p>

      <motion.div
        className={cn(
          'mt-5 min-h-[4rem] px-4 py-4 text-sn-base leading-relaxed text-[color:var(--t1)]',
          cpSurface,
          status === 'correct' && cpSurfaceSuccess,
        )}
        animate={
          status === 'correct'
            ? { scale: [1, CHECKPOINT_MOTION.settleScale, 1] }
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

      <div className="mt-5 flex flex-wrap gap-2.5">
        {remaining.map((chipIndex) => (
          <motion.button
            key={chipIndex}
            type="button"
            disabled={status === 'correct'}
            onClick={() => tap(chipIndex)}
            layout
            whileTap={{ scale: 0.97 }}
            className={cn(cpChipBase, cpChipIdle)}
          >
            {correct[chipIndex]}
          </motion.button>
        ))}
      </div>
    </CheckpointChrome>
  );
}
