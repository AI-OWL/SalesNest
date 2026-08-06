'use client';

import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { TuneTheLineScreen } from './checkpointTypes';
import { CHECKPOINT_MOTION, settleTransition } from './checkpointMotion';
import { pickCheckpointRetryNudge } from './checkpointRetryFeedback';
import { CheckpointShell } from './CheckpointShell';
import { checkpointCoachProps } from './checkpointCoachProps';
import { pulseCheckpointOutcome } from './pulseCheckpointOutcome';
import { cpPrimaryBtn, cpPrimaryBtnDone, cpSurface } from './checkpointUi';

export interface TuneTheLineCheckpointProps {
  screen: TuneTheLineScreen;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
  moduleId?: string;
}

function variantIndexForValue(value: number, count: number): number {
  if (count <= 1) return 0;
  if (count === 2) return value < 50 ? 0 : 1;
  const bucket = Math.min(count - 1, Math.floor((value / 100) * count));
  return Math.max(0, bucket);
}

export function TuneTheLineCheckpoint({
  screen,
  onComplete,
  variant = 'learner',
  moduleId,
}: TuneTheLineCheckpointProps) {
  const config = screen.payload;
  const variants = (Array.isArray(config.variants) ? config.variants : [])
    .filter(Boolean)
    .slice(0, 5);

  const zoneMin = Math.min(Number(config.correctMin) || 0, Number(config.correctMax) || 0);
  const zoneMax = Math.max(Number(config.correctMin) || 0, Number(config.correctMax) || 0);
  const mid = Math.round((zoneMin + zoneMax) / 2);

  const [value, setValue] = useState(Number.isFinite(mid) ? mid : 50);
  const [checked, setChecked] = useState(false);
  const [locked, setLocked] = useState(false);
  const [nudge, setNudge] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'wrong' | 'correct'>('idle');
  const doneRef = useRef(false);

  const activeIndex = useMemo(
    () => variantIndexForValue(value, variants.length),
    [value, variants.length],
  );
  const inZone = value >= zoneMin && value <= zoneMax;

  if (variant === 'admin') {
    return (
      <CheckpointShell title="Checkpoint · Tune the line" moduleId={moduleId} status="idle" {...checkpointCoachProps(screen, variant)}>
        <p className="text-sm text-[color:var(--t2)]">Preview — interaction disabled.</p>
        <p className="mt-2 text-xs text-[color:var(--t2)]">
          {config.leftLabel} ↔ {config.rightLabel} · band {zoneMin}–{zoneMax}
        </p>
        <p className="mt-2 text-sm text-[color:var(--t1)]">{variants[1] ?? variants[0]}</p>
      </CheckpointShell>
    );
  }

  if (variants.length < 3) {
    return (
      <CheckpointShell title="Checkpoint · Tune the line" moduleId={moduleId} status="idle" {...checkpointCoachProps(screen, variant)}>
        <p className="text-sm text-[color:var(--t2)]">This checkpoint is missing tone variants.</p>
      </CheckpointShell>
    );
  }

  function check() {
    if (doneRef.current) return;
    setChecked(true);
    if (!inZone) {
      setNudge(pickCheckpointRetryNudge('slider'));
      pulseCheckpointOutcome(setStatus, 'wrong');
      return;
    }
    doneRef.current = true;
    setLocked(true);
    setNudge(null);
    pulseCheckpointOutcome(setStatus, 'correct');
    onComplete();
  }

  return (
    <CheckpointShell
      title="Checkpoint · Tune the line"
      moduleId={moduleId}
      status={status}
      nudge={nudge}
      successMessage="That tone lands — direct without pushing."
      {...checkpointCoachProps(screen, variant, 'Tune the slider until the line feels right.')}
    >
      <p className="text-sm text-[color:var(--t2)]">
        Drag the handle until the line sits in the sweet spot — not too soft, not too hard.
      </p>

      <div className={cn('relative mt-5 min-h-[4.5rem] overflow-hidden px-5 py-4', cpSurface)}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={activeIndex}
            className="text-[15px] leading-relaxed text-[color:var(--t1)]"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            {variants[activeIndex]}
          </motion.p>
        </AnimatePresence>
      </div>

      <div className="mt-6">
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
          <span>{config.leftLabel}</span>
          <span>{config.rightLabel}</span>
        </div>

        <div className="relative px-1 pt-1 pb-3">
          <div className="relative h-2 rounded-full bg-[color:var(--line2)]">
            <div
              aria-hidden
              className="absolute top-0 h-full rounded-full bg-[color:color-mix(in_oklab,var(--blue)_35%,transparent)]"
              style={{
                left: `${zoneMin}%`,
                width: `${Math.max(zoneMax - zoneMin, 2)}%`,
              }}
            />
          </div>

          <input
            type="range"
            min={0}
            max={100}
            value={value}
            disabled={locked}
            onChange={(e) => {
              if (doneRef.current) return;
              setChecked(false);
              setNudge(null);
              setValue(Number(e.target.value));
            }}
            aria-label="Tone slider"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={value}
            className={cn(
              'absolute inset-x-0 top-1/2 z-[1] h-10 w-full -translate-y-1/2 cursor-grab appearance-none bg-transparent active:cursor-grabbing',
              'disabled:cursor-default disabled:opacity-80',
              '[&::-webkit-slider-thumb]:h-7 [&::-webkit-slider-thumb]:w-7',
              '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full',
              '[&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[color:var(--line2)]',
              '[&::-webkit-slider-thumb]:bg-[color:var(--s1)]',
              '[&::-webkit-slider-thumb]:shadow-[0_2px_10px_hsl(var(--foreground)/0.18)]',
              '[&::-webkit-slider-thumb]:transition-[box-shadow,transform] [&::-webkit-slider-thumb]:duration-150',
              'enabled:active:[&::-webkit-slider-thumb]:scale-110',
              '[&::-moz-range-thumb]:h-7 [&::-moz-range-thumb]:w-7',
              '[&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2',
              '[&::-moz-range-thumb]:border-[color:var(--line2)] [&::-moz-range-thumb]:bg-[color:var(--s1)]',
              '[&::-moz-range-thumb]:shadow-[0_2px_10px_hsl(var(--foreground)/0.18)]',
              '[&::-webkit-slider-runnable-track]:h-2 [&::-webkit-slider-runnable-track]:bg-transparent',
              '[&::-moz-range-track]:h-2 [&::-moz-range-track]:bg-transparent',
            )}
          />
        </div>
        <p className="text-center text-[11px] text-[color:var(--t2)]">
          Drag the handle · highlighted band is the correct zone
        </p>
      </div>

      <motion.button
        type="button"
        onClick={check}
        disabled={locked}
        animate={locked ? { scale: [1, CHECKPOINT_MOTION.settleScale, 1] } : { scale: 1 }}
        transition={settleTransition}
        className={cn('mt-5', locked ? cpPrimaryBtnDone : cpPrimaryBtn)}
      >
        {locked ? 'Locked in' : 'Check'}
      </motion.button>
    </CheckpointShell>
  );
}
