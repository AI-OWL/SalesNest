'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { MOTION, useRevealTiming } from '@/components/analytics/ui/motion';

export function Reveal({
  children,
  delay = 0,
  className,
  /** Stretch to fill a KPI grid cell — do not use on full-width page sections. */
  stretch = false,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  stretch?: boolean;
}) {
  const { active, opacityDuration, yDuration, delay: resolvedDelay } = useRevealTiming(delay);

  const frame = cn(
    'min-w-0 w-full',
    stretch && 'h-full [&>*]:h-full [&>*]:min-w-0',
    className,
  );

  if (!active) {
    return <div className={frame}>{children}</div>;
  }

  return (
    <motion.div
      className={frame}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        opacity: { duration: opacityDuration, delay: resolvedDelay, ease: 'easeOut' },
        y: { duration: yDuration, delay: resolvedDelay, ease: MOTION.ease },
      }}
    >
      {children}
    </motion.div>
  );
}
