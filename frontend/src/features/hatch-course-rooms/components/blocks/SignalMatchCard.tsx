'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, RotateCcw, Check, Layers, ArrowRight } from 'lucide-react';
import type { SignalMatchBlock } from '../../types';
import { cn } from '@/lib/utils';

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

interface SignalMatchCardProps {
  block: SignalMatchBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

/** One-at-a-time: one statement, click a signal type to match, then next. No drag. */
export function SignalMatchCard({ block, isCompleted, onMarkComplete, darkMode = false }: SignalMatchCardProps) {
  const { instruction, pairs } = block.content;
  const meaningOptions = useMemo(() => shuffle(pairs.map((p) => p.meaning)), [pairs]);
  const [selections, setSelections] = useState<Record<number, number>>({});
  const [currentStep, setCurrentStep] = useState(0);
  const [submitted, setSubmitted] = useState(false);

  const usedOptionIndices = useMemo(() => new Set(Object.values(selections)), [selections]);
  const allAnswered = currentStep >= pairs.length;
  const results = useMemo(
    () =>
      submitted
        ? pairs.map((p, i) => ({
            correct: selections[i] != null && meaningOptions[selections[i]!] === p.meaning,
          }))
        : null,
    [submitted, pairs, selections, meaningOptions]
  );
  const allCorrect = results?.every((r) => r.correct) ?? false;

  const pickOption = (optionIndex: number) => {
    if (submitted || currentStep >= pairs.length) return;
    setSelections((prev) => ({ ...prev, [currentStep]: optionIndex }));
    setCurrentStep((s) => s + 1);
  };

  const handleReset = () => {
    setSelections({});
    setCurrentStep(0);
    setSubmitted(false);
  };

  const handleSubmit = () => {
    if (!submitted) {
      setSubmitted(true);
      return;
    }
    onMarkComplete();
  };

  const panelStyle = darkMode ? 'bg-card/60 border-border' : 'bg-muted/30 border-border';

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border w-full',
        'bg-card',
        
        'shadow-none',
      )}
    >
      <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-accent/20 to-transparent pointer-events-none animate-[scan_6s_linear_infinite]" />
      <div className="relative z-10 py-8 sm:py-10 px-6 sm:px-10">
        <div className="flex items-center gap-4 mb-4">
          <div
            className={cn(
              'w-12 h-12 rounded-full flex items-center justify-center border-2 shrink-0',
              darkMode
                ? 'bg-primary/20 border-primary text-primary shadow-[0_0_12px_hsl(var(--primary)/0.35)]'
                : 'bg-primary/10 border-primary/40 text-primary'
            )}
          >
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">{block.title}</h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">{instruction}</p>
          </div>
        </div>

        <p className="text-sm text-muted-foreground mb-6">
          For each prospect statement, choose the <strong className="text-primary">buying signal type</strong> that
          best matches.
        </p>

        {!submitted ? (
          <>
            <div
              className={cn(
                'rounded-xl border px-4 py-3 mb-5 flex flex-wrap items-center justify-between gap-2',
                panelStyle
              )}
            >
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Statement {Math.min(currentStep + 1, pairs.length)} of {pairs.length}
              </span>
              {allAnswered && (
                <span className="text-sm font-medium text-primary">All answered — check below</span>
              )}
            </div>

            <AnimatePresence mode="wait">
              {currentStep < pairs.length ? (
                <motion.div
                  key={currentStep}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -12 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  <div
                    className={cn(
                      'rounded-xl border-l-4 p-5 sm:p-6',
                      darkMode
                        ? 'bg-primary/10 border-primary border border-border'
                        : 'bg-primary/5 border-primary border border-border'
                    )}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                      Prospect statement
                    </p>
                    <p className="text-base sm:text-lg font-semibold text-foreground leading-snug">
                      {pairs[currentStep].signal}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                      Which signal type matches?
                    </p>
                    <div className="flex flex-wrap gap-2.5">
                      {meaningOptions.map((meaning, j) => {
                        const isUsed = usedOptionIndices.has(j);
                        return (
                          <button
                            key={j}
                            type="button"
                            onClick={() => !isUsed && pickOption(j)}
                            disabled={isUsed}
                            className={cn(
                              'inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium border-2 transition-all',
                              isUsed
                                ? 'border-transparent bg-white/5 text-muted-foreground opacity-50 cursor-default'
                                :                                 darkMode
                                  ? 'border-primary/50 bg-primary/10 text-primary hover:bg-primary/20 hover:border-primary'
                                  : 'border-primary/50 bg-primary/10 text-primary hover:bg-primary/20 hover:border-primary'
                            )}
                          >
                            {meaning}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="space-y-6"
                >
                  <p className="text-sm text-foreground">
                    You&apos;ve matched all {pairs.length} statements. Review or check your answers.
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleReset}
                      className={cn(
                        'inline-flex items-center gap-2 py-3 px-5 rounded-xl font-semibold text-sm border transition-colors',
                        darkMode ? 'border-white/20 bg-white/5 text-foreground hover:bg-white/10' : 'border-border bg-muted/50 text-foreground hover:bg-muted'
                      )}
                    >
                      <RotateCcw className="w-4 h-4" />
                      Start over
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubmitted(true)}
                      className="inline-flex items-center gap-2 py-3.5 px-6 rounded-xl font-semibold text-sm bg-primary text-primary-foreground hover:opacity-90"
                    >
                      <Check className="w-4 h-4" />
                      Check answers
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        ) : (
          <>
            <div className="space-y-3">
              {pairs.map((pair, i) => (
                <div
                  key={i}
                  className={cn(
                    'rounded-xl border-2 overflow-hidden',
                    results![i].correct
                      ? darkMode
                        ? 'bg-success/10 border-success/40'
                        : 'bg-success/10 border-success/30'
                      : darkMode
                        ? 'bg-destructive/10 border-destructive/40'
                        : 'bg-destructive/10 border-destructive/30'
                  )}
                >
                  <p className="px-4 py-3 text-sm font-semibold text-foreground border-b border-white/10">
                    {pair.signal}
                  </p>
                  <p className="px-4 py-3 text-sm text-foreground/90">
                    Your match: {selections[i] != null ? meaningOptions[selections[i]!] : '—'}
                    {!results![i].correct && (
                      <span className="block mt-1 text-xs text-muted-foreground">
                        Correct: {pair.meaning}
                      </span>
                    )}
                  </p>
                </div>
              ))}
            </div>

            <div
              className={cn(
                'mt-6 flex items-start gap-3 p-4 rounded-xl border',
                allCorrect
                  ? darkMode
                    ? 'bg-success/10 border-success/30'
                    : 'bg-success/10 border-success/30'
                  : darkMode
                    ? 'bg-muted/20 border-white/10'
                    : 'bg-muted/30 border-border'
              )}
            >
              <Sparkles
                className={cn('w-5 h-5 shrink-0 mt-0.5', allCorrect ? 'text-success' : 'text-muted-foreground')}
              />
              <p className={cn('text-sm font-medium', allCorrect ? 'text-success' : 'text-muted-foreground')}>
                {allCorrect
                  ? "You've got a sharp eye for patterns. Use this on real calls to read the room."
                  : 'Review the meanings above — recognizing these signals helps you adapt on the call.'}
              </p>
            </div>
          </>
        )}

        {!isCompleted && submitted && (
          <button
            type="button"
            onClick={handleSubmit}
            className={cn(
              'mt-8 w-full sm:w-auto sm:min-w-[200px] py-4 px-6 rounded-xl font-semibold text-base flex items-center justify-center gap-2 bg-primary text-primary-foreground hover:opacity-90',
              darkMode && 'shadow-[0_0_20px_hsl(var(--primary)/0.3)]'
            )}
          >
            Continue
            <ArrowRight className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
}
