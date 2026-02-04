'use client';

import { motion } from 'framer-motion';
import { PartyPopper, ArrowRight, GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ModuleCompletionBannerProps {
  moduleTitle: string;
  nextModuleId: string | null;
  isLastModule: boolean;
  courseCompleted: boolean;
  onNext: () => void;
  onGraduate: () => void;
}

export function ModuleCompletionBanner({
  moduleTitle,
  nextModuleId,
  isLastModule,
  courseCompleted,
  onNext,
  onGraduate,
}: ModuleCompletionBannerProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className="w-full rounded-xl bg-gradient-success border border-success/30 p-6 text-center"
    >
      <PartyPopper className="w-10 h-10 text-success mx-auto mb-3" />
      <h3 className="text-xl font-bold text-foreground mb-1">
        Module Complete!
      </h3>
      <p className="text-sm text-muted-foreground mb-5">
        You&apos;ve completed <span className="font-semibold text-foreground">{moduleTitle}</span>.
        {isLastModule && courseCompleted
          ? ' You have finished all modules in this course.'
          : nextModuleId
            ? ' Ready for the next one?'
            : ' Great work so far.'}
      </p>

      <div className="flex items-center justify-center gap-3">
        {nextModuleId && !courseCompleted && (
          <Button onClick={onNext} className="gap-2">
            Continue to Next Module
            <ArrowRight className="w-4 h-4" />
          </Button>
        )}

        {isLastModule && courseCompleted && (
          <Button onClick={onGraduate} className="gap-2">
            <GraduationCap className="w-4 h-4" />
            Graduate
          </Button>
        )}
      </div>
    </motion.div>
  );
}
