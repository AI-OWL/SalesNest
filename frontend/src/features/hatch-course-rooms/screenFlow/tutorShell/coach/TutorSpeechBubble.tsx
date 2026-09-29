'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

/**
 * In-flow speech bubble with a downward triangle.
 * Sit this above TutorAvatar and pull it down with a negative margin
 * so the tip lands on the crown without overflowing a clipped parent.
 */
export function TutorSpeechBubble({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.08 } }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className={cn('relative z-20 ml-auto w-max max-w-full min-w-0', className)}
    >
      <div
        className={cn(
          'w-max max-w-full max-h-[min(40vh,16rem)] overflow-y-auto overflow-x-hidden rounded-lg',
          'border border-[color:var(--line2)] bg-[color:var(--s2)]',
          'px-3.5 py-2.5 text-left text-sn-base font-medium leading-[1.45] text-[color:var(--t1)]',
          'break-words [overflow-wrap:anywhere]',
          'shadow-[0_8px_24px_hsl(var(--foreground)/0.08)]',
        )}
      >
        {children}
      </div>
      <div className="relative mx-auto h-2.5 w-4 overflow-visible" aria-hidden>
        <span className="absolute left-1/2 top-0 -ml-[7px] h-0 w-0 border-x-[7px] border-t-[10px] border-x-transparent border-t-[color:var(--line2)]" />
        <span className="absolute left-1/2 top-px -ml-[6px] h-0 w-0 border-x-[6px] border-t-[8px] border-x-transparent border-t-[color:var(--s2)]" />
      </div>
    </motion.div>
  );
}
