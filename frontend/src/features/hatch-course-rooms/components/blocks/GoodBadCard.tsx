'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { GoodBadBlock } from '../../types';

interface GoodBadCardProps {
  block: GoodBadBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function GoodBadCard({ block, isCompleted, onMarkComplete, darkMode = false }: GoodBadCardProps) {
  const items = block.content.items ?? [];
  const [activeIndex, setActiveIndex] = useState(0);

  if (items.length === 0) return null;

  const item = items[activeIndex]!;
  const isLast = activeIndex === items.length - 1;

  const handleNext = () => {
    if (isLast) {
      onMarkComplete();
    } else {
      setActiveIndex((i) => i + 1);
    }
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
      <div className="relative z-10 py-8 sm:py-10 px-6 sm:px-10">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground mb-8">
          {block.title}
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {/* Bad practice — red glassmorphism, red glowing border */}
          <motion.div
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            className={cn(
              'rounded-2xl border-2 overflow-hidden p-6 sm:p-8 backdrop-blur-xl',
              darkMode
                ? 'bg-[hsl(0_84%_50%_/_0.2)] border-destructive/50 shadow-[0_0_24px_hsl(var(--destructive)/0.25),inset_0_0_0_1px_hsl(var(--destructive)/0.15)]'
                : 'bg-destructive/15 border-destructive/40 shadow-[0_0_20px_hsl(var(--destructive)/0.15)]'
            )}
          >
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-full bg-destructive flex items-center justify-center shrink-0 shadow-[0_0_12px_hsl(var(--destructive)/0.4)]">
                <X className="w-5 h-5 text-destructive-foreground" strokeWidth={2.5} />
              </div>
              <span className="text-sm font-bold uppercase tracking-wider text-foreground">
                Bad practice
              </span>
            </div>
            <div className="space-y-4 text-sm sm:text-base text-foreground">
              {item.prospectLine && (
                <p>
                  <strong className="font-semibold">Prospect:</strong>{' '}
                  <span className="italic">&ldquo;{item.prospectLine}&rdquo;</span>
                </p>
              )}
              <p>
                <strong className="font-semibold">Sales Rep:</strong>{' '}
                <span className="italic">&ldquo;{item.weakReply}&rdquo;</span>
              </p>
              <p>
                <strong className="font-semibold">Outcome:</strong>{' '}
                {item.consequence ?? '—'}
              </p>
            </div>
          </motion.div>

          {/* Good practice — green glassmorphism, teal glowing border */}
          <motion.div
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.05 }}
            className={cn(
              'rounded-2xl border-2 overflow-hidden p-6 sm:p-8 backdrop-blur-xl',
              darkMode
                ? 'bg-[hsl(152_60%_40%_/_0.2)] border-teal-400/50 shadow-[0_0_24px_rgba(45,212,191,0.2),inset_0_0_0_1px_rgba(45,212,191,0.1)]'
                : 'bg-success/15 border-success/40 shadow-[0_0_20px_rgba(34,197,94,0.15)]'
            )}
          >
            <div className="flex items-center gap-3 mb-6">
              <div
                className={cn(
                  'w-10 h-10 rounded-full flex items-center justify-center shrink-0',
                  darkMode
                    ? 'bg-teal-400 shadow-[0_0_12px_rgba(45,212,191,0.4)]'
                    : 'bg-success shadow-[0_0_12px_hsl(var(--success)/0.4)]'
                )}
              >
                <Check className="w-5 h-5 text-white" strokeWidth={2.5} />
              </div>
              <span className="text-sm font-bold uppercase tracking-wider text-foreground">
                Good practice
              </span>
            </div>
            <div className="space-y-4 text-sm sm:text-base text-foreground">
              {item.prospectLine && (
                <p>
                  <strong className="font-semibold">Prospect:</strong>{' '}
                  <span className="italic">&ldquo;{item.prospectLine}&rdquo;</span>
                </p>
              )}
              <p>
                <strong className="font-semibold">Sales Rep:</strong>{' '}
                <span className="italic">&ldquo;{item.strongReply}&rdquo;</span>
              </p>
              <p>
                <strong className="font-semibold">Outcome:</strong>{' '}
                {item.why ?? '—'}
              </p>
            </div>
          </motion.div>
        </div>

        <div className="flex items-center justify-between gap-4 mt-8">
          <button
            type="button"
            onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
            disabled={activeIndex === 0}
            className={cn(
              'flex items-center gap-2 py-3 px-5 rounded-xl font-semibold text-sm border transition-colors',
              darkMode
                ? 'border-white/20 bg-white/5 text-foreground hover:bg-white/10 disabled:opacity-40 disabled:pointer-events-none'
                : 'border-border bg-muted/50 text-foreground hover:bg-muted disabled:opacity-40 disabled:pointer-events-none'
            )}
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>
          <span className="text-sm font-medium text-muted-foreground tabular-nums">
            {activeIndex + 1} / {items.length}
          </span>
          <button
            type="button"
            onClick={handleNext}
            className={cn(
              'flex items-center gap-2 py-3 px-5 rounded-xl font-semibold text-sm bg-primary text-primary-foreground hover:opacity-90',
              darkMode && 'shadow-[0_0_16px_hsl(var(--primary)/0.3)]'
            )}
          >
            {isLast ? 'Complete' : 'Next'}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
