'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Target, Layers, Check } from 'lucide-react';
import type { IcpProfileHighlightBlock } from '../../types';
import { cn } from '@/lib/utils';

interface IcpProfileHighlightCardProps {
  block: IcpProfileHighlightBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function IcpProfileHighlightCard({
  block,
  isCompleted,
  onMarkComplete,
  darkMode = false,
}: IcpProfileHighlightCardProps) {
  const { instruction, profile, keyPointOptions, suggestedKeys } = block.content;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);

  const toggle = (opt: string) => {
    if (submitted) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(opt)) next.delete(opt);
      else next.add(opt);
      return next;
    });
  };

  const handleContinue = () => {
    if (!submitted) {
      setSubmitted(true);
      return;
    }
    onMarkComplete();
  };

  const hasSuggested = suggestedKeys && suggestedKeys.length > 0;
  const { name, role, company, quote, bullets } = profile;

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
      <div className="relative z-10 py-8 sm:py-10 px-6 sm:px-10">
        {/* Header */}
        <div className="flex items-center gap-4 mb-4">
          <div
            className={cn(
              'w-12 h-12 rounded-full flex items-center justify-center border-2 shrink-0',
              darkMode
                ? 'bg-primary/20 border-primary text-primary shadow-[0_0_12px_hsl(var(--primary)/0.35)]'
                : 'bg-primary/10 border-primary/40 text-primary'
            )}
          >
            <Target className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-foreground">{block.title}</h2>
            {instruction && (
              <p className="text-sm text-muted-foreground mt-1 max-w-2xl">{instruction}</p>
            )}
          </div>
        </div>

        {/* Profile card — reference: dark card, glowing teal border, icon + name + quote + bullets */}
        <div
          className={cn(
            'rounded-2xl border-2 p-6 sm:p-8 mb-6',
            darkMode
              ? 'bg-[hsl(220_25%_8%_/_0.95)] border-teal-400/50 shadow-[0_0_24px_rgba(45,212,191,0.2),inset_0_0_0_1px_rgba(45,212,191,0.08)]'
              : 'bg-[hsl(220_20%_14%)] border-teal-500/40 shadow-[0_0_20px_rgba(20,184,166,0.15)]'
          )}
        >
          {/* Top: teal icon + name + title/company */}
          <div className="flex items-start gap-4">
            <div
              className={cn(
                'w-14 h-14 rounded-full flex items-center justify-center shrink-0',
                darkMode ? 'bg-teal-400/20 text-teal-400' : 'bg-teal-500/20 text-teal-600'
              )}
            >
              <User className="w-7 h-7" />
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              {name && (
                <p className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">{name}</p>
              )}
              {(role || company) && (
                <p className="text-sm text-muted-foreground mt-1">
                  {[role, company].filter(Boolean).join(' - ')}
                </p>
              )}
            </div>
          </div>

          {/* Quote: full-height teal vertical bar on left, italic */}
          {quote && (
            <div className="mt-6 flex">
              <div
                className={cn(
                  'w-1 shrink-0 rounded-full self-stretch min-h-[2.5rem]',
                  darkMode ? 'bg-teal-400' : 'bg-teal-500'
                )}
                aria-hidden
              />
              <p className="pl-4 text-sm sm:text-base leading-relaxed text-foreground/95 italic">
                &ldquo;{quote}&rdquo;
              </p>
            </div>
          )}

          {/* Bullets: solid teal circles */}
          {bullets && bullets.length > 0 && (
            <ul className="mt-6 space-y-3">
              {bullets.map((b, i) => (
                <li key={i} className="text-sm text-foreground flex items-start gap-3">
                  <span
                    className={cn(
                      'w-2.5 h-2.5 rounded-full shrink-0 mt-1.5',
                      darkMode ? 'bg-teal-400' : 'bg-teal-500'
                    )}
                  />
                  <span className="leading-snug">{b}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Task: key points — below profile, clear separation */}
        <div
          className={cn(
            'rounded-xl border p-5',
            darkMode ? 'bg-white/5 border-white/10' : 'bg-muted/20 border-border'
          )}
        >
          <h3 className="text-sm font-semibold text-foreground mb-1">What key points do you see?</h3>
          <p className="text-xs text-muted-foreground mb-4">Select all that apply from the profile above.</p>
          <div className="flex flex-wrap gap-2.5">
            {keyPointOptions.map((opt) => {
              const isSel = selected.has(opt);
              const isCorrect = submitted && suggestedKeys?.includes(opt);
              const isWrong = submitted && isSel && !suggestedKeys?.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggle(opt)}
                  disabled={submitted}
                  className={cn(
                    'inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border-2 transition-all duration-200 min-w-[140px] shrink-0',
                    submitted
                      ? isCorrect
                        ? 'border-teal-500/50 bg-teal-500/15 text-teal-600 dark:text-teal-400'
                        : isWrong
                          ? 'border-destructive/40 bg-destructive/10 text-destructive/90'
                          : 'border-transparent bg-transparent text-muted-foreground/80'
                      : isSel
                        ? 'border-primary bg-primary/15 text-primary'
                        : 'border-border bg-transparent hover:border-primary/50 hover:bg-primary/5 text-foreground'
                  )}
                >
                  {submitted ? (
                    isCorrect ? (
                      <Check className="w-4 h-4 shrink-0" />
                    ) : isWrong ? (
                      <span className="w-4 h-4 shrink-0 text-destructive">✕</span>
                    ) : null
                  ) : (
                    isSel && <Check className="w-4 h-4 shrink-0" />
                  )}
                  <span className="whitespace-nowrap text-left">{opt}</span>
                </button>
              );
            })}
          </div>
          {!submitted && (
            <p className="text-xs text-muted-foreground mt-4">
              {selected.size} {selected.size === 1 ? 'point' : 'points'} selected
            </p>
          )}
        </div>

        {/* CTA */}
        {!isCompleted && (
          <div className="mt-6">
            <button
              type="button"
              onClick={handleContinue}
              disabled={!submitted && selected.size === 0}
              className={cn(
                'w-full sm:w-auto sm:min-w-[200px] py-3.5 px-6 rounded-xl font-semibold text-base flex items-center justify-center gap-2 transition-all',
                !submitted && selected.size === 0
                  ? 'bg-muted text-muted-foreground cursor-not-allowed'
                  : 'bg-primary text-primary-foreground hover:opacity-90 shadow-md'
              )}
            >
              <Check className="w-5 h-5 shrink-0" />
              {submitted ? 'Continue' : 'Check my picks'}
            </button>
          </div>
        )}

        <AnimatePresence>
          {submitted && hasSuggested && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={cn(
                'mt-8 pt-6 border-t',
                darkMode ? 'border-white/10' : 'border-border'
              )}
            >
              <div className="flex items-center gap-3 mb-4">
                <div
                  className={cn(
                    'w-10 h-10 rounded-lg flex items-center justify-center shrink-0',
                    darkMode ? 'bg-primary/30 border border-primary/40' : 'bg-primary/20 border border-primary/30'
                  )}
                >
                  <Layers className="w-5 h-5 text-primary" />
                </div>
                <span className="text-base font-bold text-foreground">Expert take</span>
              </div>
              <div className="space-y-3">
                {suggestedKeys!.map((s, i) => {
                  const colonIdx = s.indexOf(': ');
                  const label = colonIdx > 0 ? s.slice(0, colonIdx).trim() : null;
                  const description = colonIdx > 0 ? s.slice(colonIdx + 2).trim() : s;
                  return (
                    <div
                      key={i}
                      className={cn(
                        'flex items-start gap-3 rounded-r-xl overflow-hidden border',
                        darkMode ? 'bg-white/5 border-white/10' : 'bg-muted/30 border-border'
                      )}
                    >
                      <div className="w-1.5 shrink-0 self-stretch rounded-l-full bg-primary min-h-[3rem]" aria-hidden />
                      <div className="flex items-start gap-3 py-3.5 pr-4 pl-2">
                        <div className="w-7 h-7 rounded-md bg-primary flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-3.5 h-3.5 text-primary-foreground" strokeWidth={2.5} />
                        </div>
                        <div className="min-w-0 flex-1 pt-0.5">
                          {label && (
                            <span className="text-sm font-bold text-primary mr-1.5">{label}</span>
                          )}
                          <span
                            className={cn(
                              'text-sm leading-relaxed',
                              label ? 'text-foreground' : 'text-muted-foreground'
                            )}
                          >
                            {description}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
