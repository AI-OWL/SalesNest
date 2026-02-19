'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle } from 'lucide-react';
import type { PhrasePickerBlock } from '../../types';
import { cn } from '@/lib/utils';

interface PhrasePickerCardProps {
  block: PhrasePickerBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function PhrasePickerCard({ block, isCompleted, onMarkComplete, darkMode = false }: PhrasePickerCardProps) {
  const { scenario, instruction, phrases, correctIndices, feedbackRight, feedbackWrong } = block.content;
  const correctSet = new Set(correctIndices);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [submitted, setSubmitted] = useState(false);

  const allCorrect = correctSet.size > 0 && selected.size === correctSet.size && [...selected].every((i) => correctSet.has(i));
  const anyWrong = [...selected].some((i) => !correctSet.has(i));
  const isPerfect = allCorrect && !anyWrong;

  const handleToggle = (i: number) => {
    if (submitted) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const handleSubmit = () => {
    if (submitted) {
      onMarkComplete();
      return;
    }
    setSubmitted(true);
  };

  const getPhraseState = (i: number) => {
    if (!submitted) return null;
    const isCorrectPhrase = correctSet.has(i);
    const wasSelected = selected.has(i);
    if (isCorrectPhrase && wasSelected) return 'correct-selected';
    if (isCorrectPhrase && !wasSelected) return 'correct-missed';
    if (!isCorrectPhrase && wasSelected) return 'wrong-selected';
    return 'wrong-skipped';
  };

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
      <div>
        <span className={cn(
          'inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider mb-4 inline-block',
          darkMode ? 'border border-primary/30 bg-primary/10 text-primary' : 'border border-border bg-muted/60 text-foreground'
        )}>
          Phrase picker
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{block.title}</h2>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-6 sm:p-8 bg-transparent border-0 shadow-none"
      >
        <div className="pl-4 border-l-2 border-primary/40 mb-6">
          <p className="text-base sm:text-lg font-medium text-foreground leading-snug">{scenario}</p>
        </div>

        {instruction && (
          <p className="text-sm text-muted-foreground mb-5">{instruction}</p>
        )}

        <div className="space-y-3">
          {phrases.map((phrase, i) => {
            const state = getPhraseState(i);
            return (
              <button
                key={i}
                type="button"
                onClick={() => handleToggle(i)}
                disabled={submitted}
                className={cn(
                  'w-full text-left rounded-xl px-4 py-3 text-[15px] font-medium border-2 transition-all',
                  !submitted && 'hover:border-primary/40 hover:bg-primary/5',
                  !state && selected.has(i) && 'border-primary bg-primary/10 text-foreground',
                  !state && !selected.has(i) && 'border-border bg-background/50 text-foreground',
                  state === 'correct-selected' && 'border-success bg-success/15 text-foreground',
                  state === 'correct-missed' && 'border-success/50 bg-success/5 text-foreground border-dashed',
                  state === 'wrong-selected' && 'border-destructive bg-destructive/10 text-foreground',
                  state === 'wrong-skipped' && 'border-border bg-muted/20 text-muted-foreground'
                )}
              >
                <span className="flex items-center gap-3">
                  {submitted && state === 'correct-selected' && <CheckCircle2 className="w-5 h-5 text-success shrink-0" />}
                  {submitted && state === 'wrong-selected' && <XCircle className="w-5 h-5 text-destructive shrink-0" />}
                  {submitted && (state === 'correct-missed' || state === 'wrong-skipped') && <span className="w-5 shrink-0" />}
                  {phrase}
                </span>
              </button>
            );
          })}
        </div>

        {submitted && (
          <div
            className={cn(
              'mt-6 p-4 rounded-xl',
              isPerfect ? 'bg-success/10 border border-success/20' : 'bg-muted/30 border border-border'
            )}
          >
            <p className="text-sm font-medium text-foreground">
              {isPerfect
                ? feedbackRight ?? "You picked the right phrases. Use these on real calls."
                : feedbackWrong ?? "Some strong options were missed, and some weak ones chosen. Review the green phrases — those are the ones to use."}
            </p>
          </div>
        )}
      </motion.div>

      <button
        type="button"
        onClick={handleSubmit}
        className="w-full max-w-md py-3.5 px-6 rounded-xl font-semibold text-base bg-primary text-primary-foreground hover:bg-primary-hover transition-colors"
      >
        {submitted ? 'Continue' : 'Check my choices'}
      </button>
      </div>
    </div>
  );
}
