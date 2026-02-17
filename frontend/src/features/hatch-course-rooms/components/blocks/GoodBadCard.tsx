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
    <div className="space-y-8">
      {/* Header */}
      <div>
        <span className={cn(
          'inline-flex items-center rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wider mb-6',
          darkMode ? 'bg-muted text-muted-foreground' : 'bg-muted text-muted-foreground'
        )}>
          Learn from contrast
        </span>
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
          {block.title}
        </h2>
      </div>

      {/* Comparison Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Weak Approach */}
        <motion.div
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          className={cn(
            'overflow-hidden rounded-2xl border-2 shadow-md',
            darkMode ? 'bg-background border-border' : 'bg-white border-border'
          )}
        >
          <div className="flex items-center gap-3 px-6 py-4 bg-gradient-to-r from-destructive to-destructive/90">
            <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
              <X className="w-5 h-5 text-white" />
            </div>
            <span className="text-sm font-extrabold uppercase tracking-wider text-white">
              Weak approach
            </span>
          </div>
          <div className="p-6">
            <div className={cn(
              'rounded-xl px-5 py-4 mb-5 border-l-4',
              darkMode 
                ? 'bg-destructive/10 border-destructive' 
                : 'bg-destructive/5 border-destructive'
            )}>
              <p className="text-base leading-relaxed text-foreground font-medium italic">
                &ldquo;{item.weakReply}&rdquo;
              </p>
            </div>
            {item.consequence && (
              <div className={cn(
                'rounded-xl p-5 border-2',
                darkMode 
                  ? 'bg-destructive/5 border-destructive/30' 
                  : 'bg-destructive/5 border-destructive/20'
              )}>
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-6 h-6 rounded-md bg-destructive/20 flex items-center justify-center">
                    <span className="text-xs">⚠️</span>
                  </div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-destructive">
                    What happens:
                  </p>
                </div>
                <p className="text-sm leading-relaxed text-foreground font-medium">
                  {item.consequence}
                </p>
              </div>
            )}
          </div>
        </motion.div>

        {/* Strong Approach */}
        <motion.div
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.05 }}
          className={cn(
            'overflow-hidden rounded-2xl border-2 shadow-md',
            darkMode ? 'bg-background border-border' : 'bg-white border-border'
          )}
        >
          <div className="flex items-center gap-3 px-6 py-4 bg-gradient-to-r from-success to-success/90">
            <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
              <Check className="w-5 h-5 text-white" />
            </div>
            <span className="text-sm font-extrabold uppercase tracking-wider text-white">
              Strong approach
            </span>
          </div>
          <div className="p-6">
            <div className={cn(
              'rounded-xl px-5 py-4 mb-5 border-l-4',
              darkMode 
                ? 'bg-success/10 border-success' 
                : 'bg-success/5 border-success'
            )}>
              <p className="text-base leading-relaxed text-foreground font-medium italic">
                &ldquo;{item.strongReply}&rdquo;
              </p>
            </div>
            {item.why && (
              <div className={cn(
                'rounded-xl p-5 border-2',
                darkMode 
                  ? 'bg-success/5 border-success/30' 
                  : 'bg-success/5 border-success/20'
              )}>
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-6 h-6 rounded-md bg-success/20 flex items-center justify-center">
                    <span className="text-xs">✓</span>
                  </div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-success">
                    Why this works:
                  </p>
                </div>
                <p className="text-sm leading-relaxed text-foreground font-medium">
                  {item.why}
                </p>
              </div>
            )}
          </div>
        </motion.div>
      </div>

      {/* Navigation */}
      <div className={cn(
        'flex items-center justify-between gap-4 px-6 py-5 rounded-2xl border-2',
        darkMode ? 'bg-background border-border' : 'bg-white border-border'
      )}>
        <button
          type="button"
          onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
          disabled={activeIndex === 0}
          className={cn(
            'flex items-center gap-2 py-3 px-6 rounded-xl font-bold text-sm transition-all border-2',
            darkMode 
              ? 'bg-background border-border text-foreground hover:bg-muted disabled:opacity-40 disabled:pointer-events-none' 
              : 'bg-white border-border text-foreground hover:bg-muted disabled:opacity-40 disabled:pointer-events-none'
          )}
        >
          <ChevronLeft className="w-5 h-5" />
          Previous
        </button>
        
        <div className="flex items-center gap-3">
          <span className="text-base font-bold text-foreground tabular-nums">
            {activeIndex + 1}
          </span>
          <span className="text-muted-foreground font-medium">/</span>
          <span className="text-base font-bold text-muted-foreground tabular-nums">
            {items.length}
          </span>
        </div>
        
        <button
          type="button"
          onClick={handleNext}
          className="flex items-center gap-2 py-3 px-6 rounded-xl font-bold text-sm bg-gradient-to-r from-primary to-primary/90 text-primary-foreground hover:shadow-lg transition-all shadow-md"
        >
          {isLast ? 'Complete' : 'Next'}
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}