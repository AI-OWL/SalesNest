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
      <div className="text-center">
        <span className={cn(
          'inline-block rounded-full px-4 py-2 text-xs font-bold uppercase tracking-widest mb-4',
          darkMode ? 'border border-primary/40 bg-primary/15 text-foreground' : 'border border-border bg-muted/60 text-foreground'
        )}>
          Learn from contrast
        </span>
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
          {block.title}
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          className="overflow-hidden bg-transparent border-0 shadow-none"
        >
          <div className="flex items-center gap-2 px-6 py-3.5 bg-red-500 text-white">
            <X className="w-4 h-4 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider">Weak approach</span>
          </div>
          <div className="p-6">
            <p className="text-[15px] leading-relaxed text-foreground italic">&ldquo;{item.weakReply}&rdquo;</p>
            {item.consequence && (
              <div className="mt-5 p-4 rounded-xl border border-destructive/20 bg-destructive/5">
                <p className="text-xs font-bold uppercase tracking-wider text-destructive mb-2">What happens:</p>
                <p className="text-[15px] leading-relaxed text-foreground">{item.consequence}</p>
              </div>
            )}
          </div>
        </motion.div>

        {/* Strong approach — ref: green pill "STRONG APPROACH" + ✓, quote, "Why this works:" */}
        <motion.div
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.05 }}
          className="overflow-hidden bg-transparent border-0 shadow-none"
        >
          <div className="flex items-center gap-2 px-6 py-3.5 bg-emerald-500 text-white">
            <Check className="w-4 h-4 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider">Strong approach</span>
          </div>
          <div className="p-6">
            <p className="text-[15px] leading-relaxed text-foreground italic">&ldquo;{item.strongReply}&rdquo;</p>
            {item.why && (
              <div className="mt-5 p-4 rounded-xl border border-success/20 bg-success/5">
                <p className="text-xs font-bold uppercase tracking-wider text-success mb-2">Why this works:</p>
                <p className="text-[15px] leading-relaxed text-foreground">{item.why}</p>
              </div>
            )}
          </div>
        </motion.div>
      </div>

      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
          disabled={activeIndex === 0}
          className="flex items-center gap-2 py-3 px-5 rounded-xl font-semibold text-sm bg-transparent border-0 text-foreground hover:bg-muted/50 disabled:opacity-40 disabled:pointer-events-none"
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
          className="flex items-center gap-2 py-3 px-5 rounded-xl font-semibold text-sm bg-primary text-primary-foreground hover:bg-primary-hover"
        >
          {isLast ? 'Complete' : 'Next'}
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
