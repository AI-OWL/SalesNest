'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { GamePlanBlock } from '../../types';
import type { PhaseFlowActions } from '../../phaseFlow';

interface GamePlanBlockCardProps {
  block: GamePlanBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
  phaseFlowActions?: PhaseFlowActions;
}

export function GamePlanBlockCard({ block, isCompleted, onMarkComplete, darkMode = false, phaseFlowActions }: GamePlanBlockCardProps) {
  const items = block.content.items ?? [];
  const [activeIndex, setActiveIndex] = useState(0);

  if (items.length === 0) return null;

  const item = items[activeIndex]!;
  const isLast = activeIndex === items.length - 1;

  const handleNext = () => {
    if (isLast) {
      phaseFlowActions?.setGamePlanLines({
        line1: item.strongReply ?? '',
        line2: items.length > 1 ? (items[items.length - 1]?.strongReply ?? '') : '',
      });
      onMarkComplete();
    } else {
      setActiveIndex((i) => i + 1);
    }
  };

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border w-full border-border',
        darkMode ? 'bg-card' : 'bg-card shadow-soft',
      )}
    >
      <div className="relative z-10 py-8 sm:py-10 px-6 sm:px-10">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground mb-6 break-words">
          {block.title}
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-6">
          {/* Avoid , subtle left border, muted background */}
          <motion.div
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            className={cn(
              'rounded-xl border border-l-4 p-5 sm:p-6 min-w-0',
              darkMode
                ? 'bg-muted/15 border-border border-l-destructive/70'
                : 'bg-muted/10 border-border border-l-destructive/60',
            )}
          >
            <div className="flex items-center gap-2.5 mb-4">
              <div
                className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center shrink-0',
                  'bg-destructive/15 text-destructive',
                )}
              >
                <X className="w-4 h-4" strokeWidth={2.5} />
              </div>
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Avoid
              </span>
            </div>
            <div className="space-y-3.5 text-sm text-foreground leading-relaxed">
              {item.prospectLine && (
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Prospect</span>
                  <p className="mt-1 text-foreground/90">&ldquo;{item.prospectLine}&rdquo;</p>
                </div>
              )}
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Sales rep</span>
                <p className="mt-1 text-foreground/90">&ldquo;{item.weakReply}&rdquo;</p>
              </div>
              {(item.consequence ?? item.why) && (
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Outcome</span>
                  <p className="mt-1 text-muted-foreground">{item.consequence ?? item.why ?? '·'}</p>
                </div>
              )}
            </div>
          </motion.div>

          {/* Prefer , subtle left border, muted background */}
          <motion.div
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.05 }}
            className={cn(
              'rounded-xl border border-l-4 p-5 sm:p-6 min-w-0',
              darkMode
                ? 'bg-muted/15 border-border border-l-success/70'
                : 'bg-muted/10 border-border border-l-success/60',
            )}
          >
            <div className="flex items-center gap-2.5 mb-4">
              <div
                className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center shrink-0',
                  'bg-success/15 text-success',
                )}
              >
                <Check className="w-4 h-4" strokeWidth={2.5} />
              </div>
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Prefer
              </span>
            </div>
            <div className="space-y-3.5 text-sm text-foreground leading-relaxed">
              {item.prospectLine && (
                <div>
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Prospect</span>
                  <p className="mt-1 text-foreground/90">&ldquo;{item.prospectLine}&rdquo;</p>
                </div>
              )}
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Sales rep</span>
                <p className="mt-1 text-foreground/90">&ldquo;{item.strongReply}&rdquo;</p>
              </div>
              <div>
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Outcome</span>
                <p className="mt-1 text-muted-foreground">{item.why ?? '·'}</p>
              </div>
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
                ? 'border-border bg-muted/20 text-foreground hover:bg-muted/30 disabled:opacity-40 disabled:pointer-events-none'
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
              'flex items-center gap-2 py-3 px-5 rounded-xl font-semibold text-sm bg-muted text-foreground border border-border hover:bg-muted/80',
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
