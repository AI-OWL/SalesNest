'use client';

import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { TuneTheLineConfig } from '../sandboxCheckpoints';
import { SANDBOX_MOTION, settleTransition } from '../sandboxMotion';
import { pickSandboxRetryNudge } from '../sandboxRetryFeedback';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

export interface TuneTheLineSliderCheckpointProps {
  config: TuneTheLineConfig;
  onComplete: () => void;
  onOutcome?: (result: 'correct' | 'wrong') => void;
  variant?: 'learner' | 'admin';
}

export function TuneTheLineSliderCheckpoint({
  config,
  onComplete,
  onOutcome,
  variant = 'learner',
}: TuneTheLineSliderCheckpointProps) {
  const variants = config.variants.filter(Boolean).slice(0, 3);
  const mid = Math.round(
    (Math.min(config.correctMin, config.correctMax) +
      Math.max(config.correctMin, config.correctMax)) /
      2,
  );
  const [value, setValue] = useState(mid);
  const [checked, setChecked] = useState(false);
  const [locked, setLocked] = useState(false);
  const [nudge, setNudge] = useState<string | null>(null);
  const doneRef = useRef(false);

  const activeIndex = useMemo(() => {
    if (variants.length <= 1) return 0;
    if (variants.length === 2) return value < 50 ? 0 : 1;
    if (value < 33) return 0;
    if (value < 67) return 1;
    return 2;
  }, [value, variants.length]);

  const zoneMin = Math.min(config.correctMin, config.correctMax);
  const zoneMax = Math.max(config.correctMin, config.correctMax);
  const inZone = value >= zoneMin && value <= zoneMax;

  if (variant === 'admin') return null;
  if (!variants.length) return null;

  function check() {
    if (doneRef.current) return;
    setChecked(true);
    if (!inZone) {
      setNudge(pickSandboxRetryNudge('slider'));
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
        Drag the handle until the line sits in the sweet spot — not too soft, not too hard.
      </p>

      <div className="relative mt-4 min-h-[4.5rem] overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3">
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

      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
          <span>{config.leftLabel}</span>
          <span>{config.rightLabel}</span>
        </div>

        <div className="relative px-1 pt-1 pb-3">
          {/* Track */}
          <div className="relative h-2 rounded-full bg-[color:var(--line2)]">
            {/* Correct zone marker */}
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
              'sandbox-tune-slider absolute inset-x-0 top-1/2 z-[1] h-10 w-full -translate-y-1/2 cursor-grab appearance-none bg-transparent active:cursor-grabbing',
              'disabled:cursor-default disabled:opacity-80',
              /* WebKit thumb */
              '[&::-webkit-slider-thumb]:h-7 [&::-webkit-slider-thumb]:w-7',
              '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full',
              '[&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[color:var(--bb)]',
              '[&::-webkit-slider-thumb]:bg-[color:var(--bt)]',
              '[&::-webkit-slider-thumb]:shadow-[0_2px_10px_hsl(var(--foreground)/0.18),0_0_0_3px_color-mix(in_oklab,var(--blue)_22%,transparent)]',
              '[&::-webkit-slider-thumb]:transition-[box-shadow,transform] [&::-webkit-slider-thumb]:duration-150',
              'enabled:active:[&::-webkit-slider-thumb]:scale-110',
              /* Firefox thumb */
              '[&::-moz-range-thumb]:h-7 [&::-moz-range-thumb]:w-7',
              '[&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2',
              '[&::-moz-range-thumb]:border-[color:var(--bb)] [&::-moz-range-thumb]:bg-[color:var(--bt)]',
              '[&::-moz-range-thumb]:shadow-[0_2px_10px_hsl(var(--foreground)/0.18)]',
              /* Hide default track so custom track shows */
              '[&::-webkit-slider-runnable-track]:h-2 [&::-webkit-slider-runnable-track]:bg-transparent',
              '[&::-moz-range-track]:h-2 [&::-moz-range-track]:bg-transparent',
            )}
          />
        </div>
        <p className="text-center text-[11px] text-[color:var(--t2)]">
          Drag the handle · blue band is the correct zone
        </p>
      </div>

      <motion.button
        type="button"
        onClick={check}
        disabled={locked}
        animate={
          locked ? { scale: [1, SANDBOX_MOTION.settleScale, 1] } : { scale: 1 }
        }
        transition={settleTransition}
        className={cn(
          'mt-4 rounded-lg px-4 py-2 text-sm font-semibold transition-colors',
          locked
            ? 'bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))] text-[color:var(--blue)]'
            : 'bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]',
        )}
      >
        {locked ? 'Locked in' : 'Check'}
      </motion.button>

      {checked && !inZone && nudge ? (
        <p className="mt-2 text-sm text-[color:var(--a)]">{nudge}</p>
      ) : null}
      {locked ? (
        <p className="mt-2 text-sm text-[color:var(--blue)]">
          That tone lands — direct without pushing.
        </p>
      ) : null}
    </SandboxCheckpointShell>
  );
}
