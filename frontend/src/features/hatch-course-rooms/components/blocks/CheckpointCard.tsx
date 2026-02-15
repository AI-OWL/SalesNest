'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, XCircle, HelpCircle } from 'lucide-react';
import type { CheckpointBlock, CheckpointQuestion } from '../../types';
import { cn } from '@/lib/utils';

interface CheckpointCardProps {
  block: CheckpointBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function CheckpointCard({ block, isCompleted, onMarkComplete, darkMode = false }: CheckpointCardProps) {
  const questions = block.content.questions ?? [];
  const [qIdx, setQIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);

  if (questions.length === 0) return null;

  const q: CheckpointQuestion = questions[qIdx];
  const isCorrect = selected === q.correctIndex;
  const isLast = qIdx === questions.length - 1;

  const handleSelect = (i: number) => {
    if (showFeedback) return;
    setSelected(i);
    setShowFeedback(true);
  };

  const handleNext = () => {
    if (isLast) onMarkComplete();
    else {
      setQIdx((i) => i + 1);
      setSelected(null);
      setShowFeedback(false);
    }
  };

  return (
    <div className="premium-cinema-bg rounded-2xl overflow-hidden relative max-w-3xl mx-auto shadow-xl dark:shadow-2xl border border-border/50">
      <div className="absolute inset-0 dark:bg-[radial-gradient(circle_at_30%_50%,rgba(139,92,246,0.12)_0%,transparent_50%)] bg-[radial-gradient(circle_at_30%_50%,hsl(var(--primary)/0.06)_0%,transparent_50%)] pointer-events-none" />
      <div className="absolute inset-0 dark:bg-[radial-gradient(circle_at_70%_80%,rgba(236,72,153,0.08)_0%,transparent_50%)] pointer-events-none" />
      <div className="relative z-10 p-6 sm:p-8">
        <div className="rounded-2xl px-6 py-5 sm:px-7 sm:py-6 relative overflow-hidden mb-6 border-2 border-primary/20 bg-gradient-to-br from-primary/5 via-card to-primary/5 shadow-md dark:shadow-lg">
          <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-primary to-primary/60 rounded-l-full" />
          <div className="absolute top-0 left-0 w-full h-full pointer-events-none overflow-hidden">
            <div className="absolute -top-8 left-6 text-8xl font-serif text-primary/10 leading-none select-none">
              "
            </div>
          </div>
          <div className="flex items-start gap-3.5 relative z-10">
            <div className="mt-0.5 rounded-lg bg-primary/15 p-2.5 shrink-0">
              <HelpCircle className="w-5 h-5 text-primary" />
            </div>
            <p className="text-lg sm:text-xl md:text-2xl font-bold text-foreground leading-snug flex-1">
              {q.scenario}
            </p>
          </div>
        </div>

        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4 px-1">Choose one</p>
        <div className="space-y-4">
          {q.options.map((opt, i) => {
            const isSel = selected === i;
            const isCorr = showFeedback && i === q.correctIndex;
            const isWrong = showFeedback && isSel && !isCorrect;

            return (
              <motion.button
                key={i}
                type="button"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
                onClick={() => handleSelect(i)}
                disabled={showFeedback}
                className={cn(
                  'w-full text-left rounded-xl py-4 px-5 sm:py-5 sm:px-6 flex items-center gap-5 border-2 transition-all duration-300 shadow-sm',
                  !showFeedback &&
                    'bg-card border-border hover:border-primary/40 hover:shadow-md hover:bg-primary/[0.02] cursor-pointer',
                  showFeedback && isCorr && 'border-emerald-500/60 bg-emerald-500/15 dark:bg-emerald-500/10',
                  showFeedback && isWrong && 'border-red-500/60 bg-red-500/15 dark:bg-red-500/10',
                  showFeedback && !isSel && !isCorr && 'border-border bg-muted/40 opacity-70'
                )}
              >
                <span
                  className={cn(
                    'w-12 h-12 sm:w-14 sm:h-14 rounded-lg flex items-center justify-center text-xl font-black shrink-0 shadow-sm',
                    !showFeedback && 'premium-num-gradient text-white border border-primary/30',
                    showFeedback && isCorr && 'bg-emerald-600 text-white dark:bg-emerald-500/30 dark:text-emerald-200',
                    showFeedback && isWrong && 'bg-red-600 text-white dark:bg-red-500/30 dark:text-red-200',
                    showFeedback && !isSel && !isCorr && 'bg-muted text-muted-foreground'
                  )}
                >
                  {showFeedback && isCorr ? (
                    <CheckCircle2 className="w-6 h-6" />
                  ) : showFeedback && isWrong && isSel ? (
                    <XCircle className="w-6 h-6" />
                  ) : (
                    String.fromCharCode(65 + i)
                  )}
                </span>
                <span className="text-base sm:text-lg text-foreground leading-snug font-medium flex-1 min-w-0">
                  {opt}
                </span>
              </motion.button>
            );
          })}
        </div>

        <AnimatePresence>
          {showFeedback && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={cn(
                'mt-6 rounded-xl py-5 px-6 border-2 shadow-sm',
                isCorrect ? 'bg-emerald-500/15 border-emerald-500/40 dark:bg-emerald-500/10 dark:border-emerald-400/30' : 'bg-muted/50 border-border dark:bg-white/5 dark:border-white/10'
              )}
            >
              <p className="text-sm font-bold mb-2">
                {isCorrect ? (
                  <span className="text-emerald-700 dark:text-emerald-400">Correct</span>
                ) : (
                  <span className="text-muted-foreground">Not quite</span>
                )}
              </p>
              <p className="text-base text-foreground leading-relaxed mb-5">
                {isCorrect ? (q.feedbackRight ?? 'Well done.') : (q.feedbackWrong ?? 'Try again.')}
              </p>
              <button
                type="button"
                onClick={handleNext}
                className="premium-gradient-cta text-primary-foreground font-semibold text-base px-6 py-3 rounded-full shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all"
              >
                {isLast ? 'Continue' : 'Next question'}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
