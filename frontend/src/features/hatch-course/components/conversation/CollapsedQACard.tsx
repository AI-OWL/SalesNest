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
        'flex items-start gap-3 px-4 py-3 rounded-lg bg-muted/30 border border-border/50',
        className
      )}
    >
      <CheckCircle2 className="w-5 h-5 text-success flex-shrink-0 mt-0.5" />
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
