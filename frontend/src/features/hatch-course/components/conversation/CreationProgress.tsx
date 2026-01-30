'use client';

import { motion } from 'framer-motion';
import { Zap, CheckCircle2, Circle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CreationStep } from '@/store/hatchCourseStore';

interface CreationProgressProps {
  steps: CreationStep[];
  currentStepIndex: number;
  className?: string;
}

export function CreationProgress({
  steps,
  currentStepIndex,
  className,
}: CreationProgressProps) {
  const completedCount = steps.filter((s) => s.status === 'completed').length;
  const progressPercent = Math.round((completedCount / steps.length) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={cn(
        'p-5 rounded-xl border border-border bg-card space-y-4',
        className
      )}
    >
      <div className="flex items-center gap-2">
        <Zap className="w-5 h-5 text-warning" />
        <h3 className="font-semibold text-foreground">Creating your course...</h3>
      </div>

      <div className="space-y-2">
        <div className="h-2 rounded-full bg-muted overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-primary"
            initial={{ width: 0 }}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          />
        </div>
        <p className="text-xs text-muted-foreground text-right">{progressPercent}%</p>
      </div>

      <div className="space-y-2">
        {steps.map((step, index) => (
          <div
            key={index}
            className={cn(
              'flex items-center gap-2.5 text-sm',
              step.status === 'completed' && 'text-success',
              step.status === 'in_progress' && 'text-foreground',
              step.status === 'pending' && 'text-muted-foreground'
            )}
          >
            {step.status === 'completed' && (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            )}
            {step.status === 'in_progress' && (
              <Loader2 className="w-4 h-4 flex-shrink-0 animate-spin text-primary" />
            )}
            {step.status === 'pending' && (
              <Circle className="w-4 h-4 flex-shrink-0" />
            )}
            <span>{step.label}</span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
