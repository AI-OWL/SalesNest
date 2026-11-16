'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export function moneySliderStep(max: number): number {
  if (max >= 500_000) return 5_000;
  if (max >= 100_000) return 1_000;
  if (max >= 25_000) return 500;
  if (max >= 5_000) return 100;
  return 50;
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function snap(n: number, step: number, min: number, max: number) {
  if (step <= 0) return clamp(n, min, max);
  const snapped = Math.round(n / step) * step;
  return clamp(snapped, min, max);
}

type GoalProgressSliderProps = {
  /** Controlled amount (sales or target). */
  value: number;
  min?: number;
  max: number;
  step?: number;
  /**
   * Optional 0–1 fill for the bar (e.g. sales/target while editing target).
   * Thumb still follows the pointer while dragging; when idle, thumb sits on this fill.
   */
  fillRatio?: number;
  tone?: 'accent' | 'caution';
  disabled?: boolean;
  busy?: boolean;
  ariaLabel: string;
  /** Live updates while dragging / keyboarding. */
  onChange: (next: number) => void;
  /** Fired on pointer up / blur after a change. */
  onCommit: (next: number) => void;
  className?: string;
  /**
   * Map pointer ratio (0–1) → value. Defaults to linear min→max.
   * Use for admin target scrub where finger position is attainment (sales/target).
   */
  mapRatioToValue?: (ratio: number) => number;
};

/**
 * Pullable progress control — drag or arrow keys; numbers are owned by the parent
 * so they can run up/down in sync with the thumb.
 */
export function GoalProgressSlider({
  value,
  min = 0,
  max,
  step: stepProp,
  fillRatio,
  tone = 'accent',
  disabled = false,
  busy = false,
  ariaLabel,
  onChange,
  onCommit,
  className,
  mapRatioToValue,
}: GoalProgressSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const valueRef = useRef(value);
  const [dragging, setDragging] = useState(false);
  const [dragRatio, setDragRatio] = useState(0);
  const labelId = useId();
  const step = stepProp ?? moneySliderStep(Math.max(max, 1));
  const safeMax = Math.max(max, min + step);
  const ratioFromValue = safeMax > min ? (value - min) / (safeMax - min) : 0;
  const visualRatio = dragging
    ? clamp(dragRatio, 0, 1)
    : clamp(fillRatio ?? ratioFromValue, 0, 1);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const ratioToValue = useCallback(
    (ratio: number) => {
      const r = clamp(ratio, 0, 1);
      if (mapRatioToValue) return snap(mapRatioToValue(r), step, min, safeMax);
      return snap(min + r * (safeMax - min), step, min, safeMax);
    },
    [mapRatioToValue, step, min, safeMax],
  );

  const pointerRatio = useCallback((clientX: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return clamp((clientX - rect.left) / rect.width, 0, 1);
  }, []);

  const commit = useCallback(() => {
    onCommit(valueRef.current);
  }, [onCommit]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || busy) return;
    event.preventDefault();
    draggingRef.current = true;
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    const ratio = pointerRatio(event.clientX);
    setDragRatio(ratio);
    const next = ratioToValue(ratio);
    valueRef.current = next;
    onChange(next);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const ratio = pointerRatio(event.clientX);
    setDragRatio(ratio);
    const next = ratioToValue(ratio);
    valueRef.current = next;
    onChange(next);
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* already released */
    }
    commit();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || busy) return;
    const big = step * 10;
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      next = snap(value + step, step, min, safeMax);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      next = snap(value - step, step, min, safeMax);
    } else if (event.key === 'PageUp') {
      next = snap(value + big, step, min, safeMax);
    } else if (event.key === 'PageDown') {
      next = snap(value - big, step, min, safeMax);
    } else if (event.key === 'Home') {
      next = min;
    } else if (event.key === 'End') {
      next = safeMax;
    }
    if (next == null || next === value) return;
    event.preventDefault();
    valueRef.current = next;
    onChange(next);
  };

  const onKeyUp = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key === 'ArrowRight' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowDown' ||
      event.key === 'PageUp' ||
      event.key === 'PageDown' ||
      event.key === 'Home' ||
      event.key === 'End'
    ) {
      commit();
    }
  };

  const fillClass =
    tone === 'caution' ? 'bg-[color:var(--a)]' : 'bg-[color:var(--blue)]';
  const thumbRing =
    tone === 'caution'
      ? 'ring-[color:color-mix(in_oklab,var(--a)_45%,transparent)]'
      : 'ring-[color:color-mix(in_oklab,var(--blue)_45%,transparent)]';

  return (
    <div className={cn('relative w-full select-none', className)}>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-valuemin={min}
        aria-valuemax={safeMax}
        aria-valuenow={Math.round(value)}
        aria-label={ariaLabel}
        aria-labelledby={labelId}
        aria-disabled={disabled || busy}
        aria-busy={busy || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        className={cn(
          'group relative flex h-8 w-full cursor-grab items-center touch-none',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s1)]',
          (disabled || busy) && 'cursor-not-allowed opacity-60',
          dragging && 'cursor-grabbing',
        )}
      >
        <span id={labelId} className="sr-only">
          {ariaLabel}
        </span>
        <span className="absolute inset-x-0 h-2.5 rounded-full bg-[color:var(--s4)]" aria-hidden />
        <span
          className={cn('absolute left-0 h-2.5 rounded-full transition-[width] duration-75', fillClass)}
          style={{ width: `${visualRatio * 100}%` }}
          aria-hidden
        />
        <span
          className={cn(
            'absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color:var(--s1)]',
            'border-2 border-[color:var(--s1)] shadow-[0_1px_4px_rgba(15,23,42,0.22)] ring-2',
            thumbRing,
            tone === 'caution' ? 'bg-[color:var(--a)]' : 'bg-[color:var(--blue)]',
            'transition-transform duration-75',
            dragging ? 'scale-110' : 'group-hover:scale-105',
          )}
          style={{ left: `${visualRatio * 100}%` }}
          aria-hidden
        />
      </div>
    </div>
  );
}
