'use client';

import { useMemo, useRef, useState, useCallback, type PointerEvent as ReactPointerEvent } from 'react';
import { cn } from '@/lib/utils';
import type { RotaryDialConfig } from '../sandboxCheckpoints';
import { SandboxCheckpointShell } from './SandboxCheckpointShell';

export interface RotaryDialCheckpointProps {
  config: RotaryDialConfig;
  onComplete: () => void;
  variant?: 'learner' | 'admin';
}

/** Map pointer angle (degrees, 0 = top) to 0–100 dial value. */
function angleToValue(deg: number): number {
  // Sweep from left (-135°) through bottom to right (+135°) ≈ 270° usable arc
  const clamped = Math.max(-135, Math.min(135, deg));
  return Math.round(((clamped + 135) / 270) * 100);
}

function valueToAngle(value: number): number {
  return (value / 100) * 270 - 135;
}

export function RotaryDialCheckpoint({
  config,
  onComplete,
  variant = 'learner',
}: RotaryDialCheckpointProps) {
  const variants = config.variants.filter(Boolean).slice(0, 3);
  const mid = Math.round(
    (Math.min(config.correctMin, config.correctMax) +
      Math.max(config.correctMin, config.correctMax)) /
      2,
  );
  const [value, setValue] = useState(mid);
  const [checked, setChecked] = useState(false);
  const [dragging, setDragging] = useState(false);
  const doneRef = useRef(false);
  const dialRef = useRef<HTMLDivElement>(null);

  const activeIndex = useMemo(() => {
    if (variants.length <= 1) return 0;
    if (variants.length === 2) return value < 50 ? 0 : 1;
    if (value < 33) return 0;
    if (value < 67) return 1;
    return 2;
  }, [value, variants.length]);

  const inZone = value >= config.correctMin && value <= config.correctMax;
  const angle = valueToAngle(value);

  const updateFromPointer = useCallback((clientX: number, clientY: number) => {
    const el = dialRef.current;
    if (!el || doneRef.current) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    // atan2: 0 = right, convert so 0 = top
    const rad = Math.atan2(clientX - cx, cy - clientY);
    const deg = (rad * 180) / Math.PI;
    setChecked(false);
    setValue(angleToValue(deg));
  }, []);

  function onPointerDown(e: ReactPointerEvent) {
    if (doneRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromPointer(e.clientX, e.clientY);
  }

  function onPointerMove(e: ReactPointerEvent) {
    if (!dragging || doneRef.current) return;
    updateFromPointer(e.clientX, e.clientY);
  }

  function onPointerUp(e: ReactPointerEvent) {
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  }

  if (variant === 'admin') return null;
  if (!variants.length) return null;

  function check() {
    if (doneRef.current) return;
    setChecked(true);
    if (!inZone) return;
    doneRef.current = true;
    onComplete();
  }

  const zoneStart = valueToAngle(Math.min(config.correctMin, config.correctMax));
  const zoneEnd = valueToAngle(Math.max(config.correctMin, config.correctMax));

  return (
    <SandboxCheckpointShell title="Checkpoint · Rotary dial">
      <p className="text-sm font-medium text-[color:var(--t1)]">
        Twist the dial until the line sits in the sweet spot — not too soft, not too hard.
      </p>

      <div
        className={cn(
          'mt-4 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3',
          'text-[15px] leading-relaxed text-[color:var(--t1)]',
        )}
      >
        {variants[activeIndex]}
      </div>

      <div className="mt-5 flex flex-col items-center gap-3">
        <div className="relative flex w-full max-w-[220px] items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
          <span className="max-w-[5.5rem] text-left leading-tight">{config.leftLabel}</span>
          <span className="max-w-[5.5rem] text-right leading-tight">{config.rightLabel}</span>
        </div>

        <div
          ref={dialRef}
          className={cn(
            'relative h-[160px] w-[160px] touch-none select-none rounded-full',
            'border-2 border-[color:var(--line2)] bg-[color:var(--s1)]',
            'shadow-[inset_0_2px_8px_hsl(var(--foreground)/0.06)]',
            !doneRef.current && 'cursor-grab active:cursor-grabbing',
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          role="slider"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value}
          aria-label="Tone dial"
        >
          {/* Correct zone arc marker (approximate wedge via border segment) */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-2 rounded-full border-4 border-transparent"
            style={{
              borderTopColor: 'color-mix(in oklab, var(--blue) 45%, transparent)',
              transform: `rotate(${(zoneStart + zoneEnd) / 2}deg)`,
            }}
          />
          {/* Knob pointer */}
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 h-[58px] w-1 origin-bottom rounded-full bg-[color:var(--blue)]"
            style={{ transform: `translateX(-50%) translateY(-100%) rotate(${angle}deg)` }}
          />
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[color:var(--bb)] bg-[color:var(--bt)]" />
        </div>
        <p className="text-[11px] text-[color:var(--t2)]">Drag to rotate · correct zone marked</p>
      </div>

      <button
        type="button"
        onClick={check}
        disabled={doneRef.current}
        className={cn(
          'mt-4 rounded-lg px-4 py-2 text-sm font-semibold transition-colors',
          doneRef.current
            ? 'bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s1))] text-[color:var(--blue)]'
            : 'bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]',
        )}
      >
        {doneRef.current ? 'Locked in' : 'Check'}
      </button>

      {checked && !inZone ? (
        <p className="mt-2 text-sm text-[color:var(--a)]">
          Close — nudge toward the middle zone and check again.
        </p>
      ) : null}
      {doneRef.current ? (
        <p className="mt-2 text-sm text-[color:var(--blue)]">That tone lands — direct without pushing.</p>
      ) : null}
    </SandboxCheckpointShell>
  );
}
