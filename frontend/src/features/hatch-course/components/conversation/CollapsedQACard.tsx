'use client';

import { motion } from 'framer-motion';
import { CheckCircle2, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CollapsedQACardProps {
  question: string;
  answer: string;
  className?: string;
}

export function CollapsedQACard({
  question,
  answer,
  className,
}: CollapsedQACardProps) {
  const truncatedQuestion =
    question.length > 60 ? question.slice(0, 60) + '...' : question;
  const truncatedAnswer =
    answer.length > 50 ? answer.slice(0, 50) + '...' : answer;

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={cn(
        'flex items-start gap-3 rounded-lg border border-border/70 bg-muted/15 px-3 py-2.5 dark:border-white/[0.06] dark:bg-white/[0.03]',
        className,
      )}
    >
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground opacity-80" strokeWidth={2} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground truncate">
          {truncatedQuestion}
        </p>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground mt-0.5">
          <ArrowRight className="w-3 h-3 flex-shrink-0" />
          <span className="truncate">{truncatedAnswer}</span>
        </p>
      </div>
    </motion.div>
  );
}
