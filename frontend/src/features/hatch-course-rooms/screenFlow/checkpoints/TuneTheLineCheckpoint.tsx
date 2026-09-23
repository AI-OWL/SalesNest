'use client';

import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TuneTheLineScreen } from './checkpointTypes';
import { CHECKPOINT_MOTION, settleTransition, shakeTransition } from './checkpointMotion';
import { CheckpointChrome } from './CheckpointChrome';
import { checkpointCoachProps } from './checkpointCoachProps';
import { pulseCheckpointOutcome } from './pulseCheckpointOutcome';
import type { CheckpointInteractionProps } from './checkpointInteractionProps';
import { cpPrimaryBtn, cpPrimaryBtnDone, cpSurface, cpSurfaceSuccess } from './checkpointUi';

export interface TuneTheLineCheckpointProps extends CheckpointInteractionProps {
  screen: TuneTheLineScreen;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
}

function takeIsCorrect(index: number, count: number, zoneMin: number, zoneMax: number): boolean {
  if (count <= 1) return true;
  const lo = (index / count) * 100;
  const hi = ((index + 1) / count) * 100;
  return lo < zoneMax && hi > zoneMin;
}

export function TuneTheLineCheckpoint({
  screen,
  onComplete,
  variant = 'learner',
  moduleId,
  mode = 'screen',
  onIncorrect,
  explanation,
}: TuneTheLineCheckpointProps) {
  const config = screen.payload;
  const teach =
    (typeof explanation === 'string' && explanation.trim()) ||
    (typeof (config as { explanation?: string }).explanation === 'string'
      ? String((config as { explanation?: string }).explanation).trim()
      : '');
  const variants = (Array.isArray(config.variants) ? config.variants : [])
    .filter(Boolean)
    .slice(0, 5);

  const zoneMin = Math.min(Number(config.correctMin) || 0, Number(config.correctMax) || 0);
  const zoneMax = Math.max(Number(config.correctMin) || 0, Number(config.correctMax) || 0);

  const winnerTarget = useMemo(() => {
    const winners = variants
      .map((_, i) => i)
      .filter((i) => takeIsCorrect(i, variants.length, zoneMin, zoneMax));
    if (!winners.length) return (variants.length - 1) / 2;
    return winners.reduce((a, b) => a + b, 0) / winners.length;
  }, [variants, zoneMin, zoneMax]);

  const [index, setIndex] = useState(0);
  const [nudge, setNudge] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const doneRef = useRef(false);

  if (variants.length < 3) {
    return (
      <CheckpointChrome
        mode={mode}
        title="Checkpoint · Tune the line"
        moduleId={moduleId}
        status="idle"
        coach={checkpointCoachProps(screen, variant)}
      >
        <p className="text-sm text-[color:var(--t2)]">This checkpoint is missing tone variants.</p>
      </CheckpointChrome>
    );
  }

  const locked = status === 'correct';
  const inZone = takeIsCorrect(index, variants.length, zoneMin, zoneMax);

  function morph(next: number) {
    if (doneRef.current) return;
    setIndex(Math.max(0, Math.min(variants.length - 1, next)));
    setNudge(null);
    if (status === 'wrong') setStatus('idle');
  }

  function check() {
    if (doneRef.current) return;
    if (!inZone) {
      const nextNudge =
        index < winnerTarget
          ? 'Still a bit soft. Firm it one step and check again.'
          : 'A bit too hard. Soften it one step and check again.';
      setNudge(nextNudge);
      pulseCheckpointOutcome(setStatus, 'wrong');
      onIncorrect?.({
        correct: false,
        explanation: teach,
        nudge: nextNudge,
      });
      return;
    }
    doneRef.current = true;
    setNudge(null);
    pulseCheckpointOutcome(setStatus, 'correct');
    onComplete();
  }

  return (
    <CheckpointChrome
      mode={mode}
      title="Checkpoint · Tune the line"
      moduleId={moduleId}
      status={status}
      nudge={nudge}
      successMessage="That tone lands. Direct without pushing."
      coach={checkpointCoachProps(
        screen,
        variant,
        'Soften or firm the line until you would actually say it.',
      )}
    >
      <p className="text-sm leading-relaxed text-[color:var(--t2)]">
        Same reply. Change the tone until you would actually say it.
      </p>

      <div
        className={cn(
          'mt-5 overflow-hidden transition-colors duration-300',
          locked ? cpSurfaceSuccess : cpSurface,
          status === 'wrong' && 'border-[color:color-mix(in_oklab,var(--r)_40%,var(--line2))]',
        )}
      >
        <div className="flex items-center justify-between border-b border-[color:var(--line2)] px-5 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]">
            Live line
          </p>
          <p className="text-[11px] font-medium tabular-nums tracking-[0.06em] text-[color:var(--t2)]">
            Take {index + 1} <span className="opacity-50">/ {variants.length}</span>
          </p>
        </div>

        <div className="px-5 py-7 sm:px-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={index}
              initial={{ opacity: 0, y: 10 }}
              animate={
                status === 'wrong'
                  ? { opacity: 1, y: 0, x: [0, -5, 5, -3, 0] }
                  : { opacity: 1, y: 0, x: 0 }
              }
              exit={{ opacity: 0, y: -8 }}
              transition={status === 'wrong' ? shakeTransition : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                'text-[1.1rem] font-medium leading-[1.7] tracking-tight text-[color:var(--t1)] sm:text-[1.25rem]',
                locked && 'text-[color:var(--blue)]',
              )}
            >
              "{variants[index]}"
            </motion.p>
          </AnimatePresence>
        </div>

        <div className="border-t border-[color:var(--line2)] px-5 py-4 sm:px-6">
          <div className="relative h-1.5 rounded-full bg-[color:var(--line2)]">
            {locked && (
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${((index + 0.5) / variants.length) * 100}%` }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-y-0 left-0 rounded-full bg-[color:var(--blue)] opacity-70"
              />
            )}
            <motion.div
              className={cn(
                'absolute top-1/2 size-3.5 -translate-y-1/2 rounded-full border-2 border-[color:var(--s1)] transition-colors duration-300',
                locked ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--t1)]',
              )}
              style={{
                boxShadow: locked
                  ? '0 0 0 4px color-mix(in oklab, var(--blue) 25%, transparent)'
                  : '0 1px 3px color-mix(in oklab, black 25%, transparent)',
              }}
              animate={{
                left: `${((index + 0.5) / variants.length) * 100}%`,
                scale: locked ? [1, 1.35, 1] : 1,
              }}
              transition={
                locked
                  ? {
                      left: { type: 'spring', stiffness: 420, damping: 32 },
                      scale: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
                    }
                  : { type: 'spring', stiffness: 420, damping: 32 }
              }
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
            <span>{config.leftLabel}</span>
            <span>{config.rightLabel}</span>
          </div>
        </div>
      </div>

      <div className={cn('mt-5 flex items-center gap-3 transition-opacity duration-300', locked && 'opacity-40')}>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          disabled={locked || index === 0}
          onClick={() => morph(index - 1)}
          className={cn(
            'inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-semibold transition-colors',
            'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
            'enabled:hover:border-[color:var(--bb)] enabled:hover:bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))]',
            'disabled:cursor-default disabled:opacity-35',
          )}
        >
          <Minus className="size-4" aria-hidden />
          Softer
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          disabled={locked || index === variants.length - 1}
          onClick={() => morph(index + 1)}
          className={cn(
            'inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border px-3 text-sm font-semibold transition-colors',
            'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
            'enabled:hover:border-[color:var(--bb)] enabled:hover:bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))]',
            'disabled:cursor-default disabled:opacity-35',
          )}
        >
          Firmer
          <Plus className="size-4" aria-hidden />
        </motion.button>
      </div>

      <motion.button
        type="button"
        onClick={check}
        disabled={locked}
        animate={locked ? { scale: [1, CHECKPOINT_MOTION.settleScale, 1] } : { scale: 1 }}
        transition={settleTransition}
        className={cn('mt-5 w-full', locked ? cpPrimaryBtnDone : cpPrimaryBtn)}
      >
        {locked ? 'Locked in' : 'That is the one'}
      </motion.button>
    </CheckpointChrome>
  );
}