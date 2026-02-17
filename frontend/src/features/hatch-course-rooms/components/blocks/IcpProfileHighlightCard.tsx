'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Target, Layers, Check } from 'lucide-react';
import type { IcpProfileHighlightBlock } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';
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
    <div className="space-y-6">
      <BlockCardHeader
        icon={<Target className="w-5 h-5 text-primary" />}
        iconBg={darkMode ? 'hsl(var(--primary) / 0.15)' : 'hsl(var(--primary) / 0.08)'}
        iconBorder={darkMode ? 'hsl(var(--primary) / 0.3)' : 'hsl(var(--primary) / 0.2)'}
        title={block.title}
        isCompleted={isCompleted}
        darkMode={darkMode}
        accentColor="hsl(var(--primary))"
      />

      <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">{instruction}</p>

      {/* Two-column: profile | key points */}
      <div className="grid grid-cols-1 lg:grid-cols-[0.92fr_1.08fr] gap-6 lg:gap-8">
        {/* Left: prospect profile card */}
        <div className="overflow-hidden flex flex-col bg-transparent border-0 shadow-none">
          <div className="h-1.5 w-full bg-gradient-to-r from-primary/70 via-primary/50 to-primary/30" aria-hidden />
          <div className="p-6 border-b border-border/50 bg-transparent">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary/25 to-primary/5 border border-primary/25 flex items-center justify-center shrink-0 shadow-sm">
                <User className="w-7 h-7 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                {name && <p className="font-semibold text-foreground text-lg truncate">{name}</p>}
                {(role || company) && (
                  <p className="text-sm text-muted-foreground mt-0.5 truncate">
                    {[role, company].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
            </div>
          </div>
          <div className="p-6 flex-1 min-h-0 overflow-y-auto space-y-5">
            {quote && (
              <p className="text-sm text-foreground/90 leading-relaxed pl-4 border-l-4 border-primary/50 italic">
                &ldquo;{quote}&rdquo;
              </p>
            )}
            {bullets && bullets.length > 0 && (
              <ul className="space-y-2.5">
                {bullets.map((b, i) => (
                  <li key={i} className="text-sm text-foreground flex items-start gap-3">
                    <span className="w-2 h-2 rounded-full bg-primary/70 shrink-0 mt-1.5" />
                    <span className="leading-snug">{b}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Right: key points selection */}
        <div className="overflow-hidden flex flex-col bg-transparent border-0 shadow-none">
          <div className="h-1.5 w-full bg-gradient-to-r from-primary/50 via-primary/30 to-primary/10" aria-hidden />
          <div className="p-6 flex-1 flex flex-col">
            <h3 className="text-sm font-semibold text-foreground mb-1">What key points do you see?</h3>
            <p className="text-xs text-muted-foreground mb-5">Select all that apply from the profile.</p>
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
                      'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-all duration-200 min-w-[160px] shrink-0',
                      submitted
                        ? isCorrect
                          ? 'border-primary/40 bg-primary/10 text-primary'
                          : isWrong
                            ? 'border-border/60 bg-muted/25 text-muted-foreground'
                            : 'border-transparent bg-transparent text-muted-foreground/80'
                        : isSel
                          ? 'border-primary/60 bg-primary/15 text-primary shadow-sm'
                          : 'border-border bg-transparent hover:border-primary/40 hover:bg-primary/5 text-foreground'
                    )}
                  >
                    {submitted ? (
                      isCorrect ? <Check className="w-3.5 h-3.5 shrink-0 text-primary" /> : isWrong ? <span className="w-3.5 h-3.5 shrink-0 text-muted-foreground">·</span> : null
                    ) : (
                      isSel && <Check className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="whitespace-nowrap">{opt}</span>
                  </button>
                );
              })}
            </div>
            {!submitted && (
              <p className="text-xs text-muted-foreground mt-5 pt-4 border-t border-border">
                {selected.size} {selected.size === 1 ? 'point' : 'points'} selected
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Single CTA bar at bottom */}
      {!isCompleted && (
        <div className="p-5 bg-transparent border-0 shadow-none">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            {!submitted && (
              <span className="text-sm text-muted-foreground sm:order-1">
                {selected.size} {selected.size === 1 ? 'point' : 'points'} selected
              </span>
            )}
            <button
              type="button"
              onClick={handleContinue}
              disabled={!submitted && selected.size === 0}
              className={cn(
                'w-full sm:w-auto sm:min-w-[220px] py-3.5 px-6 rounded-xl font-semibold text-base flex items-center justify-center gap-2 transition-all sm:order-2',
                !submitted && selected.size === 0
                  ? 'bg-muted text-muted-foreground cursor-not-allowed'
                  : 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-md'
              )}
            >
              <Check className="w-5 h-5 shrink-0" />
              {submitted ? 'Continue' : 'Check my picks'}
            </button>
          </div>
        </div>
      )}

      <AnimatePresence>
        {submitted && hasSuggested && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={cn(
              'pt-6 mt-6 border-t border-border/50',
              darkMode ? 'bg-transparent' : 'bg-white'
            )}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5 text-primary-foreground" />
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
                      'flex items-start gap-3 rounded-r-xl overflow-hidden border-0',
                      darkMode ? 'bg-muted/20' : 'bg-muted/30'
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
                        <span className={cn(
                          'text-sm leading-relaxed',
                          label ? 'text-foreground' : 'text-muted-foreground'
                        )}>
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
  );
}
