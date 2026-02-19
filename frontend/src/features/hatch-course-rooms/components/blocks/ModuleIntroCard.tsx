'use client';

import { motion } from 'framer-motion';
import { BookOpen, Headphones, PenLine, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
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
  const { body } = block.content;
  const showPill = stepIndex != null && totalSteps != null && totalSteps > 0;

  return (
    <div
      className={cn(
        'relative min-h-full overflow-hidden rounded-2xl border backdrop-blur-xl',
        darkMode
          ? 'bg-[hsl(220_30%_10%_/_0.65)] border-white/10 shadow-xl'
          : 'bg-card/80 border-border shadow-lg'
      )}
    >
      {/* Subtle scanning animation (hero HUD feel) */}
      {darkMode && (
        <div className="absolute inset-0 z-0 opacity-30 pointer-events-none hatch-hero-scan" />
      )}

      <div className="relative z-10 py-12 sm:py-16 px-6 sm:px-10 text-center flex flex-col items-center">
        {showPill && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className={cn(
              'inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] mb-6',
              darkMode ? 'border border-teal-400/50 bg-teal-400/10 text-foreground' : 'border border-border bg-muted/60 text-foreground'
            )}
          >
            <BookOpen className="w-3.5 h-3.5" strokeWidth={1.5} />
            Lesson {stepIndex! + 1} of {totalSteps}
          </motion.div>
        )}

        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.06 }}
          className="text-3xl sm:text-4xl md:text-5xl font-extrabold mb-2 text-foreground leading-[1.35]"
        >
          Welcome to
        </motion.h2>
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className={cn(
            'text-3xl sm:text-4xl md:text-5xl font-extrabold mb-6 text-foreground leading-[1.35]',
            darkMode && 'module-intro-title-glow'
          )}
        >
          {block.title}
        </motion.h2>
        {body && (
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.14 }}
            className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto mb-10 leading-loose"
          >
            {body}
          </motion.p>
        )}

        {/* Feature tiles: horizontal glass cards, thin-line icons, teal accent */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 mb-10"
        >
          {[
            { icon: BookOpen, label: 'Read' },
            { icon: Headphones, label: 'Listen' },
            { icon: PenLine, label: 'Practice' },
          ].map(({ icon: Icon, label }, i) => (
            <button
              key={label}
              type="button"
              className={cn(
                'inline-flex items-center gap-2.5 rounded-xl px-5 sm:px-6 py-3.5 font-semibold text-sm transition-all border',
                darkMode
                  ? 'bg-white/5 border-teal-400/30 text-foreground hover:bg-teal-400/10 hover:border-teal-400/50'
                  : 'bg-muted/80 border-border text-foreground hover:bg-muted hover:border-teal-400/40'
              )}
            >
              <Icon className="w-4 h-4 text-teal-400" strokeWidth={1.5} />
              {label}
            </button>
          ))}
        </motion.div>

        {!isCompleted && (
          <motion.button
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.3 }}
            type="button"
            onClick={onMarkComplete}
            className={cn(
              'font-bold text-base sm:text-lg px-8 sm:px-10 py-3.5 sm:py-4 rounded-full transition-all duration-300 flex items-center justify-center gap-2 mx-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              darkMode
                ? 'bg-transparent border-2 border-primary/60 text-primary hover:border-primary hover:shadow-[0_0_20px_rgba(255,77,77,0.35)]'
                : 'bg-transparent border-2 border-primary text-primary hover:shadow-[0_0_20px_rgba(255,77,77,0.2)]'
            )}
          >
            Begin learning
            <ChevronRight className="w-5 h-5" strokeWidth={2} />
          </motion.button>
        )}
      </div>
    </div>
  );
}
