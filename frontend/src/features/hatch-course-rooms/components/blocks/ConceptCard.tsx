'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ConceptBlock } from '../../types';
import { cn } from '@/lib/utils';

interface ConceptCardProps {
  block: ConceptBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function ConceptCard({ block, isCompleted, onMarkComplete, darkMode = false }: ConceptCardProps) {
  const { body, concepts } = block.content;
  const [conceptIndex, setConceptIndex] = useState(0);
  const list = concepts ?? [];
  const hasConcepts = list.length > 0;
  const showAsList = hasConcepts && list.length <= 6;
  const showAsStepper = hasConcepts && list.length > 6;
  const isLastConcept = conceptIndex >= list.length - 1;
  const lastConcept = list.length > 0 ? list[list.length - 1] : null;

  const handleNext = () => {
    if (isLastConcept) onMarkComplete();
    else setConceptIndex((i) => i + 1);
  };

  return (
    <div className="bg-muted/30 dark:bg-gradient-to-br dark:from-slate-900/50 dark:to-slate-800/50 rounded-3xl overflow-hidden -m-2 p-2">
      <div className="grid grid-cols-1 lg:grid-cols-[0.9fr_1.35fr] gap-8 lg:gap-10 items-start">
        <div className="lg:sticky lg:top-24 lg:max-w-md">
          <motion.span
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            className="inline-block rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-xs font-bold uppercase tracking-widest text-primary mb-6"
          >
            Core concept
          </motion.span>
          <motion.h2
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.05 }}
            className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-foreground leading-tight mb-4"
          >
            {block.title}
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
            className="text-base sm:text-lg text-muted-foreground leading-relaxed"
          >
            {body}
          </motion.p>
        </div>

        <div className="space-y-3 sm:space-y-4 min-w-0">
          {showAsList &&
            list.map((item, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + i * 0.06 }}
                className="bg-card rounded-2xl py-4 px-5 sm:py-5 sm:px-6 shadow-sm border border-border premium-card-hover"
              >
                <div className="flex items-start gap-4 sm:gap-5">
                  <div className="premium-num-gradient w-12 h-12 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl flex items-center justify-center text-lg sm:text-xl font-black shrink-0 shadow-lg">
                    {i + 1}
                  </div>
                  <div>
                    <p className="text-[15px] sm:text-base text-foreground leading-relaxed">
                      {item}
                    </p>
                  </div>
                </div>
              </motion.div>
            ))}

          {showAsList && lastConcept && list.length > 1 && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl bg-primary/10 border border-primary/25 py-4 px-5"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-primary mb-1.5">
                Remember
              </p>
              <p className="text-[15px] leading-relaxed text-foreground">
                {lastConcept}
              </p>
            </motion.div>
          )}

          {showAsStepper && (
            <div className="space-y-4">
              <AnimatePresence mode="wait">
                <motion.p
                  key={conceptIndex}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="text-[15px] leading-relaxed text-foreground min-h-[4rem]"
                >
                  {list[conceptIndex]}
                </motion.p>
              </AnimatePresence>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setConceptIndex((i) => Math.max(0, i - 1))}
                  disabled={conceptIndex === 0}
                  className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Back
                </button>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {conceptIndex + 1} / {list.length}
                </span>
                <button
                  type="button"
                  onClick={handleNext}
                  className="flex items-center gap-1.5 text-sm font-semibold text-primary"
                >
                  {isLastConcept ? 'Continue' : 'Next'}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {!hasConcepts && (
            <button
              type="button"
              onClick={onMarkComplete}
              className="w-full py-3.5 rounded-xl font-semibold bg-primary text-primary-foreground hover:bg-primary-hover"
            >
              Continue
            </button>
          )}
        </div>
      </div>

      {!isCompleted && showAsList && (
        <div className="mt-8 flex justify-end">
          <button
            type="button"
            onClick={onMarkComplete}
            className="premium-gradient-cta text-primary-foreground font-bold px-8 py-3.5 rounded-full shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all"
          >
            Continue →
          </button>
        </div>
      )}
    </div>
  );
}
