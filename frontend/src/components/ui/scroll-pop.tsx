'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

export type ScrollPopProps = {
  children: ReactNode;
  className?: string;
  /** Extra delay (ms) on top of the base entrance, for staggering siblings. */
  delayMs?: number;
  /** Fraction of the element that must be visible before it pops in. */
  amount?: number;
};

/**
 * Reveals content with a soft "pop" (scale + rise + fade) the first time it
 * scrolls into view, instead of animating on mount. Use for below-the-fold
 * sections so scrolling feels alive; above-the-fold content should keep a
 * normal mount animation since there's nothing to scroll to reveal it.
 * Respects `prefers-reduced-motion` — jumps straight to the end state.
 */
export function ScrollPop({ children, className, delayMs = 0, amount = 0.2 }: ScrollPopProps) {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduceMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  return (
    <motion.div
      className={cn(className)}
      initial={reduceMotion ? false : { opacity: 0, y: 28, scale: 0.96 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount }}
      transition={{
        type: 'spring',
        stiffness: 400,
        damping: 30,
        mass: 0.85,
        delay: reduceMotion ? 0 : delayMs / 1000,
      }}
    >
      {children}
    </motion.div>
  );
}
