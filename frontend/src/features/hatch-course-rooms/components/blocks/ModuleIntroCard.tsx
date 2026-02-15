'use client';

import { motion } from 'framer-motion';
import { BookOpen, ChevronRight } from 'lucide-react';
import type { ModuleIntroBlock } from '../../types';

interface ModuleIntroCardProps {
  block: ModuleIntroBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
  stepIndex?: number;
  totalSteps?: number;
}

export function ModuleIntroCard({
  block,
  isCompleted,
  onMarkComplete,
  darkMode = false,
  stepIndex,
  totalSteps,
}: ModuleIntroCardProps) {
  const { body, whatYoullDo } = block.content;
  const showPill = stepIndex != null && totalSteps != null && totalSteps > 0;
  const items = whatYoullDo ?? [];

  return (
    <div className="premium-gradient-hero min-h-full overflow-hidden relative">
      <div className="absolute inset-0 dark:bg-[radial-gradient(circle_at_50%_50%,rgba(139,92,246,0.12)_0%,transparent_70%)] bg-[radial-gradient(circle_at_50%_50%,hsl(var(--primary)/0.08)_0%,transparent_70%)] pointer-events-none" />
      <div className="relative z-10 py-12 sm:py-16 px-6 sm:px-10 text-center flex flex-col items-center">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/15 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-foreground mb-6"
        >
          <BookOpen className="w-3.5 h-3.5" />
          {showPill ? `Lesson ${stepIndex! + 1} of ${totalSteps}` : 'Module intro'}
        </motion.div>

        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="text-3xl sm:text-4xl md:text-5xl font-extrabold leading-[1.15] mb-5 premium-gradient-text"
        >
          {block.title}
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto mb-12 leading-relaxed"
        >
          {body}
        </motion.p>

        {items.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5 max-w-4xl mx-auto mb-12 w-full">
            {items.slice(0, 3).map((item, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.18 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
                className="premium-glass rounded-2xl p-6 sm:p-7 text-left premium-card-hover border border-border min-h-[140px] sm:min-h-[160px] flex flex-col"
              >
                <div className="text-2xl sm:text-3xl font-black premium-gradient-text mb-3">
                  {String(i + 1).padStart(2, '0')}
                </div>
                <p className="text-sm sm:text-[15px] text-muted-foreground leading-relaxed flex-1">
                  {item}
                </p>
              </motion.div>
            ))}
          </div>
        )}

        {!isCompleted && (
          <motion.button
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
            type="button"
            onClick={onMarkComplete}
            className="premium-gradient-cta text-primary-foreground font-bold text-base sm:text-lg px-8 sm:px-10 py-3.5 sm:py-4 rounded-full shadow-lg hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300 flex items-center justify-center gap-2 mx-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Begin learning
            <ChevronRight className="w-5 h-5" />
          </motion.button>
        )}
      </div>
    </div>
  );
}
