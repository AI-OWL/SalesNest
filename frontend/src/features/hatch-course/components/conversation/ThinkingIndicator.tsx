'use client';

import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ThinkingIndicatorProps {
  className?: string;
  /** When set, shows a full-width status card (wizard). Omit for compact inline dots (thread). */
  message?: string;
  submessage?: string;
}

export function ThinkingIndicator({ className, message, submessage }: ThinkingIndicatorProps) {
  if (message) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className={cn(
          'flex max-w-lg flex-col gap-2 rounded-xl border border-violet-500/25 bg-violet-500/[0.07] px-4 py-4 dark:border-violet-400/20 dark:bg-violet-500/[0.1]',
          className,
        )}
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center gap-2.5">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-violet-600 dark:text-violet-300" aria-hidden />
          <p className="text-sm font-medium leading-snug text-foreground">{message}</p>
        </div>
        {submessage ? <p className="pl-[1.625rem] text-xs leading-relaxed text-muted-foreground">{submessage}</p> : null}
      </motion.div>
    );
  }

  return (
    <div className={cn('flex w-fit items-center gap-1.5 rounded-lg bg-muted/30 px-4 py-3', className)}>
      {[0, 1, 2].map((index) => (
        <motion.span
          key={index}
          className="h-2 w-2 rounded-full bg-primary"
          animate={{
            opacity: [0.3, 1, 0.3],
          }}
          transition={{
            duration: 1.2,
            repeat: Infinity,
            delay: index * 0.2,
            ease: 'easeInOut',
          }}
        />
      ))}
    </div>
  );
}
