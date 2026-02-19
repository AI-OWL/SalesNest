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
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border w-full',
        'bg-[#0f1322]',
        'border-[#e8392d]/30',
        'shadow-[0_0_0_1px_rgba(232,57,45,0.06),0_32px_80px_rgba(0,0,0,0.6)]',
      )}
    >
      <div className="absolute top-0 left-16 right-16 h-px bg-gradient-to-r from-transparent via-[#e8392d]/50 to-transparent pointer-events-none" />
      <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[500px] h-64 bg-[radial-gradient(ellipse,rgba(232,57,45,0.06)_0%,transparent_70%)] pointer-events-none" />
      <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-teal-400/20 to-transparent pointer-events-none animate-[scan_6s_linear_infinite]" />
      <div className="relative z-10 space-y-6 py-8 sm:py-10 px-6 sm:px-10">
      <BlockCardHeader
        icon={<Flag className="w-5 h-5 text-primary" />}
        iconBg={darkMode ? 'hsl(var(--primary) / 0.15)' : 'hsl(var(--primary) / 0.08)'}
        iconBorder={darkMode ? 'hsl(var(--primary) / 0.3)' : 'hsl(var(--primary) / 0.2)'}
        title={block.title}
        isCompleted={isCompleted}
        darkMode={darkMode}
        accentColor="hsl(var(--primary))"
      />

      <div className="overflow-hidden bg-transparent border-0 shadow-none">
        <div className="px-0 pt-0 pb-5">
          <div className="flex items-start gap-3">
            <div className="shrink-0 w-9 h-9 rounded-lg bg-warning/10 border border-warning/20 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4 text-warning" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-warning mb-1">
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
                    !showFeedback && 'border-border bg-background hover:border-warning/30 hover:bg-warning/5',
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
    </div>
  );
}
