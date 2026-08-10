'use client';

/**
 * Sandbox-only wrapper: delayed fade/slide-in + one-time highlight pulse
 * when a checkpoint appears after section body text.
 */

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { SANDBOX_MOTION } from './sandboxMotion';
import styles from './sandboxLayout.module.css';

export function SandboxCheckpointHost({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      className={cn(styles.checkpointHost, styles.checkpointHandoff, className)}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        delay: SANDBOX_MOTION.handoffDelay,
        duration: SANDBOX_MOTION.handoffDuration,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </motion.div>
  );
}
