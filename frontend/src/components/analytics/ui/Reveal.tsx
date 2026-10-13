'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { MOTION, useIntroOnce } from '@/components/analytics/ui/motion';

/**
 * Transform-only entrance — never fades or blurs surfaces (avoids washed-out cards).
 */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const intro = useIntroOnce();

  const frame = cn('h-full min-w-0 w-full [&>*]:h-full [&>*]:min-w-0', className);

  if (!intro) {
    return <div className={frame}>{children}</div>;
  }

  const cappedDelay = Math.min(delay, 0.35);

  return (
    <motion.div
      className={frame}
      initial={{ y: 8 }}
      animate={{ y: 0 }}
      transition={{ duration: MOTION.reveal, delay: cappedDelay, ease: MOTION.ease }}
    >
      {children}
    </motion.div>
  );
}
