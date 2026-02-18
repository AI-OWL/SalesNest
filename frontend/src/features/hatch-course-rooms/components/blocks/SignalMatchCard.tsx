'use client';

import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, GripVertical, RotateCcw, Check } from 'lucide-react';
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

  const handleResetAll = () => {
    if (submitted) return;
    setSelections({});
  };

  const handleSubmit = () => {
    if (!submitted) {
      setSubmitted(true);
      return;
    }
    onMarkComplete();
  };

  return (
    <div className="space-y-6">
      <div>
        <span className={cn(
          'inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider mb-4 inline-block',
          darkMode ? 'border border-primary/30 bg-primary/10 text-primary' : 'border border-border bg-muted/60 text-foreground'
        )}>
          Signal match
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{block.title}</h2>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-6 sm:p-8 bg-transparent border-0 shadow-none"
      >
        <p className="text-foreground mb-2">{instruction}</p>
        <p className="text-sm text-muted-foreground mb-6">
          Drag a <strong className="text-primary">buying signal type</strong> from the right and drop it onto the matching <strong className="text-primary">prospect statement</strong> on the left.
        </p>

        {!submitted ? (
          <>
            {/* Status bar */}
            <div className={cn(
              'flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 mb-6 border',
              darkMode ? 'bg-card/50 border-border/60' : 'bg-white border-border shadow-sm'
            )}>
              <span className="text-sm font-bold uppercase tracking-wider text-foreground">Buying signal type</span>
              <span className="text-sm font-semibold text-primary">
                {Object.keys(selections).length} of {pairs.length} matched – drag onto a statement
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div>
                <div className={cn(
                  'rounded-xl px-4 py-3 mb-3 border',
                  darkMode ? 'bg-card/30 border-border/60' : 'bg-white border-border shadow-sm'
                )}>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">Prospect statements</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Drop a signal type onto each statement</p>
                </div>
                <div className="space-y-3">
                  {pairs.map((pair, i) => (
                    <div
                      key={i}
                      className={cn(
                        'rounded-xl overflow-hidden border',
                        darkMode ? 'bg-card/30 border-border/60' : 'bg-white border-border shadow-sm'
                      )}
                    >
                      <p className="px-4 py-3 text-[15px] font-semibold text-foreground border-b border-border/60">
                        {pair.signal}
                      </p>
                      <div
                        onDragOver={(e) => handleDragOver(e, i)}
                        onDragLeave={handleDragLeave}
                        onDrop={(e) => handleDrop(e, i)}
                        className={cn(
                          'min-h-[52px] px-4 py-3 transition-colors border-2 border-dashed rounded-b-xl',
                          dragOverIndex === i
                            ? 'border-primary bg-primary/10 border-solid'
                            : 'border-border/70 bg-muted/20 hover:bg-muted/30'
                        )}
                      >
                        {selections[i] != null ? (
                          <button
                            type="button"
                            onClick={() => clearMatch(i)}
                            className="w-full text-left rounded-lg px-3 py-2 text-sm font-medium bg-primary/15 text-primary border border-primary/30 hover:bg-primary/20 transition-colors"
                          >
                            {meaningOptions[selections[i]!]}
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground">Drop a signal type here</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div className={cn(
                  'rounded-xl px-4 py-3 mb-3 border',
                  darkMode ? 'bg-card/30 border-border/60' : 'bg-white border-border shadow-sm'
                )}>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">Buying signal type</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Drag these signals to match the statements.</p>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {meaningOptions.map((meaning, j) => {
                    const isUsed = usedOptionIndices.has(j);
                    return (
                      <div
                        key={j}
                        draggable={!isUsed}
                        onDragStart={(e) => !isUsed && handleDragStart(e, j)}
                        className={cn(
                          'inline-flex items-center gap-2.5 rounded-xl px-4 py-3 text-[15px] font-medium border-2 transition-all cursor-default',
                          isUsed
                            ? 'border-border/50 bg-muted/30 text-muted-foreground opacity-60'
                            : 'border-primary/50 bg-primary/15 text-primary hover:bg-primary/25 hover:border-primary cursor-grab active:cursor-grabbing'
                        )}
                      >
                        {!isUsed && <GripVertical className="w-4 h-4 text-primary shrink-0" />}
                        {meaning}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom actions: Reset All + Check Answers */}
            <div className="flex flex-wrap items-center gap-3 mt-8">
              <button
                type="button"
                onClick={handleResetAll}
                className={cn(
                  'inline-flex items-center gap-2 py-3 px-5 rounded-xl font-semibold text-sm border transition-colors',
                  darkMode ? 'border-border bg-card/50 text-foreground hover:bg-muted/50' : 'border-border bg-white text-foreground hover:bg-muted/50 shadow-sm'
                )}
              >
                <RotateCcw className="w-4 h-4" />
                Reset All
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!allSelected}
                className={cn(
                  'inline-flex items-center gap-2 py-3 px-6 rounded-xl font-semibold text-sm bg-primary text-primary-foreground hover:bg-primary/90 transition-colors',
                  !allSelected && 'opacity-50 cursor-not-allowed'
                )}
              >
                Check Answers
                <Check className="w-4 h-4" />
              </button>
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-foreground mb-4">Prospect statements</h3>
              <div className="space-y-3">
                {pairs.map((pair, i) => (
                  <div
                    key={i}
                    className={cn(
                      'rounded-xl px-4 py-3 text-[15px] font-medium border-2',
                      results![i].correct ? 'bg-success/20 border-success text-foreground' : 'bg-destructive/10 border-destructive/30 text-foreground'
                    )}
                  >
                    {pair.signal}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-foreground mb-4">Buying signal type</h3>
              <div className="space-y-3">
                {pairs.map((_, i) => (
                  <div
                    key={i}
                    className={cn(
                      'rounded-xl px-4 py-3 text-[15px] font-medium border-2',
                      results![i].correct ? 'bg-success/20 border-success text-foreground' : 'border-border bg-background/50 text-foreground'
                    )}
                  >
                    {selections[i] != null ? meaningOptions[selections[i]!] : '—'}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {submitted && (
          <div
            className={cn(
              'mt-8 flex items-start gap-3 p-4 rounded-xl',
              allCorrect ? 'bg-success/10 border border-success/20' : 'bg-muted/30 border border-border'
            )}
          >
            <Sparkles className={cn('w-5 h-5 shrink-0 mt-0.5', allCorrect ? 'text-success' : 'text-muted-foreground')} />
            <p className={cn('text-sm font-medium', allCorrect ? 'text-success' : 'text-muted-foreground')}>
              {allCorrect
                ? "You've got a sharp eye for patterns. Use this on real calls to read the room."
                : 'Review the meanings above — recognizing these signals helps you adapt on the call.'}
            </p>
          </div>
        )}
      </motion.div>

      {!isCompleted && submitted && (
        <button
          type="button"
          onClick={handleSubmit}
          className="w-full max-w-sm py-4 px-8 rounded-xl font-semibold text-base flex items-center justify-center gap-2 bg-primary text-primary-foreground hover:bg-primary-hover"
        >
          Continue
        </button>
      )}
    </div>
  );
}
