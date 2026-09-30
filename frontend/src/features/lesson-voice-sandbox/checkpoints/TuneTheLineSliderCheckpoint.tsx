'use client';

import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TuneTheLineConfig } from '../sandboxCheckpoints';
import { SANDBOX_MOTION, settleTransition } from '../sandboxMotion';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

export interface TuneTheLineSliderCheckpointProps {
  config: TuneTheLineConfig;
  onComplete: () => void;
  onOutcome?: (result: 'correct' | 'wrong') => void;
  variant?: 'learner' | 'admin';
}

function takeIsCorrect(index: number, count: number, zoneMin: number, zoneMax: number): boolean {
  if (count <= 1) return true;
  const lo = (index / count) * 100;
  const hi = ((index + 1) / count) * 100;
  return lo < zoneMax && hi > zoneMin;
}

export function TuneTheLineSliderCheckpoint({
  config,
  onComplete,
  onOutcome,
  variant = 'learner',
}: TuneTheLineSliderCheckpointProps) {
  const variants = config.variants.filter(Boolean).slice(0, 5);
  const zoneMin = Math.min(config.correctMin, config.correctMax);
  const zoneMax = Math.max(config.correctMin, config.correctMax);
  const winnerTarget = useMemo(() => {
    const winners = variants
      .map((_, i) => i)
      .filter((i) => takeIsCorrect(i, variants.length, zoneMin, zoneMax));
    if (!winners.length) return (variants.length - 1) / 2;
    return winners.reduce((a, b) => a + b, 0) / winners.length;
  }, [variants, zoneMin, zoneMax]);

  const [index, setIndex] = useState(0);
  const [nudge, setNudge] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const doneRef = useRef(false);

  if (variant === 'admin') return null;
  if (variants.length < 3) return null;

  function morph(next: number) {
    if (doneRef.current) return;
    setIndex(Math.max(0, Math.min(variants.length - 1, next)));
    setNudge(null);
  }

  function check() {
    if (doneRef.current) return;
    if (!takeIsCorrect(index, variants.length, zoneMin, zoneMax)) {
      setNudge(
        index < winnerTarget
          ? 'Still a bit soft. Firm it one step and check again.'
          : 'A bit too hard. Soften it one step and check again.',
      );
      onOutcome?.('wrong');
      return;
    }
    doneRef.current = true;
    setLocked(true);
    setNudge(null);
    onOutcome?.('correct');
    onComplete();
  }

  return (
    <SandboxCheckpointShell title="Checkpoint · Tune the line">
      <p className="text-sm font-medium text-[color:var(--t1)]">
        Same reply. Change the tone until you would actually say it.
      </p>
      <div className="mt-4 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-5">
        <AnimatePresence mode="wait">
          <motion.p
            key={index}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="text-sn-base leading-relaxed text-[color:var(--t1)]"
          >
            “{variants[index]}”
          </motion.p>
        </AnimatePresence>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          disabled={locked || index === 0}
          onClick={() => morph(index - 1)}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-[color:var(--line2)] py-3 text-sm font-semibold disabled:opacity-35"
        >
          <Minus className="size-4" aria-hidden />
          Softer
        </button>
        <button
          type="button"
          disabled={locked || index === variants.length - 1}
          onClick={() => morph(index + 1)}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-[color:var(--line2)] py-3 text-sm font-semibold disabled:opacity-35"
        >
          Firmer
          <Plus className="size-4" aria-hidden />
        </button>
      </div>
      <motion.button
        type="button"
        disabled={locked}
        onClick={check}
        animate={locked ? { scale: [1, SANDBOX_MOTION.settleScale, 1] } : { scale: 1 }}
        transition={settleTransition}
        className={cn(
          'mt-3 w-full rounded-xl py-2.5 text-sm font-semibold',
          locked ? 'bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))] text-[color:var(--blue)]' : 'bg-[color:var(--blue)] text-white',
        )}
      >
        That is the one
      </motion.button>
      {nudge && !locked ? <p className="mt-2 text-sm text-[color:var(--a)]">{nudge}</p> : null}
    </SandboxCheckpointShell>
  );
}
