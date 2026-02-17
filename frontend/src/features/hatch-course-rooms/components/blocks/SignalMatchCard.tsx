'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, GripVertical, X } from 'lucide-react';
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

const DRAG_KEY = 'signal-match-option-index';

interface SignalMatchCardProps {
  block: SignalMatchBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function SignalMatchCard({ block, isCompleted, onMarkComplete, darkMode = false }: SignalMatchCardProps) {
  const { instruction, pairs } = block.content;
  const meaningOptions = useMemo(() => shuffle(pairs.map((p) => p.meaning)), [pairs]);
  const [selections, setSelections] = useState<Record<number, number>>({});
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const usedOptionIndices = useMemo(() => new Set(Object.values(selections)), [selections]);
  const allSelected = pairs.every((_, i) => selections[i] != null);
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

  const handleDragStart = (e: React.DragEvent, optionIndex: number) => {
    e.dataTransfer.setData(DRAG_KEY, String(optionIndex));
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDragOver = (e: React.DragEvent, statementIndex: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverIndex(statementIndex);
  };

  const handleDragLeave = () => setDragOverIndex(null);

  const handleDrop = (e: React.DragEvent, statementIndex: number) => {
    e.preventDefault();
    setDragOverIndex(null);
    const raw = e.dataTransfer.getData(DRAG_KEY);
    const optionIndex = raw === '' ? -1 : parseInt(raw, 10);
    if (optionIndex < 0 || optionIndex >= meaningOptions.length) return;
    setSelections((prev) => ({ ...prev, [statementIndex]: optionIndex }));
  };

  const clearMatch = (statementIndex: number) => {
    if (submitted) return;
    setSelections((prev) => {
      const next = { ...prev };
      delete next[statementIndex];
      return next;
    });
  };

  const handleSubmit = () => {
    if (!submitted) {
      setSubmitted(true);
      return;
    }
    onMarkComplete();
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <span className={cn(
          'inline-flex items-center rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wider mb-6',
          darkMode 
            ? 'bg-muted text-muted-foreground' 
            : 'bg-muted text-muted-foreground'
        )}>
          Signal match
        </span>
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground mb-4">
          {block.title}
        </h2>
        <p className="text-base text-muted-foreground leading-relaxed max-w-3xl">
          {instruction}
        </p>
        <p className="text-sm text-muted-foreground mt-3 leading-relaxed">
          Drag a <strong className="text-primary font-semibold">buying signal type</strong> from the right and drop it onto the matching <strong className="text-primary font-semibold">prospect statement</strong> on the left.
        </p>
      </div>

      {/* Progress Indicator */}
      {!submitted && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            'flex items-center justify-between px-6 py-4 rounded-2xl border-2',
            darkMode 
              ? 'bg-background border-border' 
              : 'bg-white border-border shadow-sm'
          )}
        >
          <span className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Buying Signal Type
          </span>
          <span className="text-base font-bold text-primary">
            {Object.keys(selections).length} of {pairs.length} matched — drag onto a statement
          </span>
        </motion.div>
      )}

      {/* Main Content */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {!submitted ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Left Column: Prospect Statements */}
            <div>
              <div className={cn(
                'px-6 py-5 rounded-2xl mb-6 border-2',
                darkMode 
                  ? 'bg-background border-border' 
                  : 'bg-white border-border shadow-sm'
              )}>
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-foreground mb-1.5">
                  Prospect Statements
                </h3>
                <p className="text-xs text-muted-foreground font-medium">
                  Drop a signal type onto each statement
                </p>
              </div>

              <div className="space-y-4">
                {pairs.map((pair, i) => (
                  <div
                    key={i}
                    className={cn(
                      'rounded-2xl overflow-hidden border-2 transition-all',
                      darkMode 
                        ? 'bg-background border-border' 
                        : 'bg-white border-border shadow-sm'
                    )}
                  >
                    <div className="px-5 py-4 border-b-2 border-border">
                      <p className="text-[15px] font-semibold text-foreground leading-relaxed">
                        {pair.signal}
                      </p>
                    </div>
                    <div
                      onDragOver={(e) => handleDragOver(e, i)}
                      onDragLeave={handleDragLeave}
                      onDrop={(e) => handleDrop(e, i)}
                      className={cn(
                        'min-h-[80px] px-5 py-4 transition-all border-2 border-dashed -m-px rounded-b-2xl',
                        dragOverIndex === i
                          ? 'border-primary bg-primary/5 border-solid'
                          : selections[i] != null
                            ? 'border-primary/30 bg-primary/5 border-solid'
                            : 'border-transparent bg-muted/10 hover:bg-muted/20'
                      )}
                    >
                      {selections[i] != null ? (
                        <div className="relative group">
                          <div className={cn(
                            'rounded-xl px-4 py-3 transition-all border-2',
                            darkMode
                              ? 'bg-primary/10 text-primary border-primary/30'
                              : 'bg-gradient-to-br from-primary to-primary/90 text-primary-foreground border-primary shadow-md'
                          )}>
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-[15px] font-semibold leading-relaxed">
                                {meaningOptions[selections[i]!]}
                              </span>
                              <button
                                type="button"
                                onClick={() => clearMatch(i)}
                                className={cn(
                                  'shrink-0 w-7 h-7 rounded-full flex items-center justify-center transition-all',
                                  darkMode
                                    ? 'bg-primary/20 hover:bg-primary/30 text-primary'
                                    : 'bg-white/20 hover:bg-white/30 text-primary-foreground'
                                )}
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center h-full">
                          <span className="text-sm text-muted-foreground font-medium">
                            Drop a signal type here
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Buying Signals */}
            <div>
              <div className={cn(
                'px-6 py-5 rounded-2xl mb-6 border-2',
                darkMode 
                  ? 'bg-background border-border' 
                  : 'bg-white border-border shadow-sm'
              )}>
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-foreground mb-1.5">
                  Buying Signal Type
                </h3>
                <p className="text-xs text-muted-foreground font-medium">
                  Drag these signals to match the statements
                </p>
              </div>

              <div className="space-y-3">
                {meaningOptions.map((meaning, j) => {
                  const isUsed = usedOptionIndices.has(j);
                  return (
                    <div
                      key={j}
                      draggable={!isUsed}
                      onDragStart={(e) => !isUsed && handleDragStart(e, j)}
                      className={cn(
                        'flex items-center gap-3 rounded-2xl px-5 py-4 text-[15px] font-semibold border-2 transition-all',
                        isUsed
                          ? 'border-border/50 bg-muted/20 text-muted-foreground/50 opacity-50'
                          : darkMode
                            ? 'border-primary/50 bg-background text-foreground hover:border-primary hover:shadow-md cursor-grab active:cursor-grabbing'
                            : 'border-primary bg-white text-foreground hover:border-primary/70 hover:shadow-lg cursor-grab active:cursor-grabbing shadow-sm'
                      )}
                    >
                      {!isUsed && <GripVertical className="w-5 h-5 text-muted-foreground shrink-0" />}
                      <span className="leading-relaxed">{meaning}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Results View */
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div>
              <div className={cn(
                'px-6 py-5 rounded-2xl mb-6 border-2',
                darkMode 
                  ? 'bg-background border-border' 
                  : 'bg-white border-border shadow-sm'
              )}>
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-foreground">
                  Prospect Statements
                </h3>
              </div>
              <div className="space-y-3">
                {pairs.map((pair, i) => (
                  <div
                    key={i}
                    className={cn(
                      'rounded-2xl px-5 py-4 text-[15px] font-semibold border-2 transition-all',
                      results![i].correct 
                        ? 'bg-success/10 border-success text-foreground shadow-sm' 
                        : 'bg-destructive/10 border-destructive/50 text-foreground'
                    )}
                  >
                    {pair.signal}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className={cn(
                'px-6 py-5 rounded-2xl mb-6 border-2',
                darkMode 
                  ? 'bg-background border-border' 
                  : 'bg-white border-border shadow-sm'
              )}>
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-foreground">
                  Buying Signal Type
                </h3>
              </div>
              <div className="space-y-3">
                {pairs.map((_, i) => (
                  <div
                    key={i}
                    className={cn(
                      'rounded-2xl px-5 py-4 text-[15px] font-semibold border-2 transition-all',
                      results![i].correct 
                        ? 'bg-success/10 border-success text-foreground shadow-sm' 
                        : darkMode
                          ? 'border-border bg-background/50 text-foreground'
                          : 'border-border bg-white text-foreground shadow-sm'
                    )}
                  >
                    {selections[i] != null ? meaningOptions[selections[i]!] : '—'}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Feedback Message */}
        {submitted && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className={cn(
              'mt-8 flex items-start gap-4 p-6 rounded-2xl border-2',
              allCorrect 
                ? 'bg-success/10 border-success/30 shadow-md' 
                : 'bg-muted/30 border-border'
            )}
          >
            <Sparkles className={cn(
              'w-6 h-6 shrink-0 mt-1', 
              allCorrect ? 'text-success' : 'text-muted-foreground'
            )} />
            <p className={cn(
              'text-base font-medium leading-relaxed', 
              allCorrect ? 'text-foreground' : 'text-muted-foreground'
            )}>
              {allCorrect
                ? "You've got a sharp eye for patterns. Use this on real calls to read the room."
                : 'Review the meanings above — recognizing these signals helps you adapt on the call.'}
            </p>
          </motion.div>
        )}
      </motion.div>

      {/* Action Button */}
      {!isCompleted && (
        <div className="flex justify-center pt-4">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!submitted && !allSelected}
            className={cn(
              'px-10 py-4 rounded-2xl font-bold text-base transition-all shadow-md',
              !submitted && !allSelected 
                ? 'bg-muted text-muted-foreground cursor-not-allowed' 
                : 'bg-gradient-to-r from-primary to-primary/90 text-primary-foreground hover:shadow-xl hover:scale-[1.02] active:scale-[0.98]'
            )}
          >
            {submitted ? 'Continue' : 'Check my matches'}
          </button>
        </div>
      )}
    </div>
  );
}