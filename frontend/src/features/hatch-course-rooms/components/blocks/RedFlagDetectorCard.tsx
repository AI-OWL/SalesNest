'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, XCircle, Flag } from 'lucide-react';
import type { RedFlagDetectorBlock } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';
import { cn } from '@/lib/utils';

interface RedFlagDetectorCardProps {
  block: RedFlagDetectorBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function RedFlagDetectorCard({ block, isCompleted, onMarkComplete, darkMode = false }: RedFlagDetectorCardProps) {
  const { scenario, options, genericIndex, feedbackRight, feedbackWrong } = block.content;
  const [selected, setSelected] = useState<number | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);

  const isCorrect = selected === genericIndex;

  const handleSelect = (i: number) => {
    if (showFeedback) return;
    setSelected(i);
    setShowFeedback(true);
  };

  const handleContinue = () => onMarkComplete();

  return (
    <div className="space-y-6">
      <BlockCardHeader
        icon={<Flag className="w-5 h-5 text-primary" />}
        iconBg={darkMode ? 'hsl(var(--primary) / 0.15)' : 'hsl(var(--primary) / 0.08)'}
        iconBorder={darkMode ? 'hsl(var(--primary) / 0.3)' : 'hsl(var(--primary) / 0.2)'}
        title={block.title}
        isCompleted={isCompleted}
        darkMode={darkMode}
        accentColor="hsl(var(--primary))"
      />

      <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="px-6 sm:p-8 pt-6 sm:pt-8 pb-5">
          <div className="flex items-start gap-3">
            <div className="shrink-0 w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-1">
                Red flag detector
              </p>
              <p className="text-[15px] leading-relaxed text-foreground font-medium">
                {scenario}
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-border px-6 sm:px-8 py-5 space-y-2">
          {options.map((opt, i) => {
            const isSel = selected === i;
            const isCorr = showFeedback && i === genericIndex;
            const isWrong = showFeedback && isSel && !isCorrect;

            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 2 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
              >
                <button
                  type="button"
                  onClick={() => handleSelect(i)}
                  disabled={showFeedback}
                  className={cn(
                    'w-full text-left rounded-xl px-4 py-3.5 flex items-center gap-3 border transition-all',
                    !showFeedback && 'border-border bg-background hover:border-amber-500/30 hover:bg-amber-500/5',
                    showFeedback && isCorr && 'border-destructive/40 bg-destructive/10',
                    showFeedback && isWrong && 'border-destructive/40 bg-destructive/10',
                    showFeedback && !isSel && !isCorr && 'border-border bg-muted/20 opacity-60'
                  )}
                >
                  <span
                    className={cn(
                      'shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold',
                      !showFeedback && 'bg-muted text-muted-foreground',
                      showFeedback && isCorr && 'bg-destructive/20 text-destructive',
                      showFeedback && isWrong && 'bg-destructive/20 text-destructive',
                      showFeedback && !isSel && !isCorr && 'bg-muted text-muted-foreground'
                    )}
                  >
                    {showFeedback && isCorr ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : showFeedback && isWrong && isSel ? (
                      <XCircle className="w-4 h-4" />
                    ) : (
                      String.fromCharCode(65 + i)
                    )}
                  </span>
                  <span className="text-[15px] text-foreground">{opt}</span>
                </button>
              </motion.div>
            );
          })}
        </div>

        <AnimatePresence>
          {showFeedback && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25 }}
              className="border-t border-border px-6 sm:px-8 py-5 bg-muted/20"
            >
              <div className="flex items-start gap-3">
                {isCorrect ? (
                  <div className="shrink-0 w-10 h-10 rounded-xl bg-destructive/15 border border-destructive/30 flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5 text-destructive" />
                  </div>
                ) : (
                  <div className="shrink-0 w-10 h-10 rounded-xl bg-muted flex items-center justify-center">
                    <XCircle className="w-5 h-5 text-muted-foreground" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[15px] leading-relaxed text-foreground mb-4">
                    {isCorrect
                      ? feedbackRight ?? "That's the generic one — prospects hear this all the time."
                      : feedbackWrong ?? "Not quite. Look for the option that sounds like every other vendor."}
                  </p>
                  <button
                    type="button"
                    onClick={handleContinue}
                    className="py-2.5 px-5 rounded-lg font-semibold text-sm bg-primary text-primary-foreground hover:bg-primary-hover transition-colors"
                  >
                    Continue
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
