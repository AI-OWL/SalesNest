'use client';

import { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { teamsMotion } from '@/features/teams/motion';

type Props = {
  value: number | null | undefined;
  decimals?: number;
  suffix?: string;
  /** e.g. modules "x/13" — pass numerator as value and total separately */
  ofTotal?: number;
  className?: string;
  ariaLabel?: string;
};

function format(n: number, decimals: number) {
  return n.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
  });
}

/**
 * Count-up number for KPIs. Null → "—" with no animation.
 * Respects prefers-reduced-motion. Screen readers get the final value only.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = '',
  ofTotal,
  className,
  ariaLabel,
}: Props) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(0);
  const prev = useRef<number | null>(null);

  useEffect(() => {
    if (value == null || Number.isNaN(value)) {
      prev.current = null;
      return;
    }
    if (reduce) {
      setDisplay(value);
      prev.current = value;
      return;
    }
    const from = prev.current == null ? 0 : prev.current;
    prev.current = value;
    const controls = animate(from, value, {
      duration: teamsMotion.duration.number,
      ease: teamsMotion.ease,
      onUpdate: (v) => setDisplay(v),
    });
    return () => controls.stop();
  }, [value, reduce]);

  if (value == null || Number.isNaN(value)) {
    return (
      <span className={cn('tabular-nums text-[color:var(--t3)]', className)} aria-label={ariaLabel || 'Not verified'}>
        —
      </span>
    );
  }

  const shown =
    ofTotal != null
      ? `${Math.round(display)}/${ofTotal}`
      : `${format(display, decimals)}${suffix}`;
  const finalLabel =
    ariaLabel ||
    (ofTotal != null ? `${Math.round(value)} of ${ofTotal}` : `${format(value, decimals)}${suffix}`);

  return (
    <span className={cn('tabular-nums', className)} aria-label={finalLabel}>
      <span aria-hidden>{shown}</span>
      <span className="sr-only">{finalLabel}</span>
    </span>
  );
}
