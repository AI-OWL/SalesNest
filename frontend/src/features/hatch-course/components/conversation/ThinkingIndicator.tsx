'use client';

import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface ThinkingIndicatorProps {
  className?: string;
}

export function ThinkingIndicator({ className }: ThinkingIndicatorProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-1.5 px-4 py-3 rounded-lg bg-muted/30 w-fit',
        className
      )}
    >
      {[0, 1, 2].map((index) => (
        <motion.span
          key={index}
          className="w-2 h-2 rounded-full bg-primary"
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
