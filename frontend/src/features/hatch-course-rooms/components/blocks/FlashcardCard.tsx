'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { FlashcardBlock } from '../../types';

interface FlashcardCardProps {
  block: FlashcardBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function FlashcardCard({ block, isCompleted, onMarkComplete, darkMode = false }: FlashcardCardProps) {
  const cards = block.content.cards ?? [];
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  if (cards.length === 0) return null;

  const current = cards[index]!;
  const isLast = index === cards.length - 1;

  const handleNext = () => {
    if (isLast) {
      onMarkComplete();
    } else {
      setIndex((i) => i + 1);
      setFlipped(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <span className={cn(
          'inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider mb-4 inline-block',
          darkMode ? 'border border-primary/30 bg-primary/10 text-primary' : 'border border-border bg-muted/60 text-foreground'
        )}>
          Flashcard card
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{block.title}</h2>
      </div>

      {block.content.tip && (
        <p className="text-sm text-muted-foreground max-w-2xl">{block.content.tip}</p>
      )}

      <div style={{ perspective: '1000px' }} className="max-w-2xl mx-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={index}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }}
          >
            <motion.div
              onClick={() => setFlipped(!flipped)}
              animate={{ rotateY: flipped ? 180 : 0 }}
              transition={{ duration: 0.5, type: 'spring', stiffness: 120 }}
              style={{ transformStyle: 'preserve-3d', cursor: 'pointer' }}
              className="relative w-full min-h-[280px] sm:min-h-[320px]"
            >
              <div
                style={{ backfaceVisibility: 'hidden' }}
                className="absolute inset-0 rounded-3xl border-2 border-primary/30 bg-gradient-to-br from-primary/25 to-primary/20 training-block-shadow-primary flex flex-col justify-center text-center p-8 premium-card-hover"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-primary/90 mb-4">
                  Question • Tap to flip
                </p>
                <h3 className="text-lg sm:text-xl font-bold text-foreground leading-relaxed">
                  {current.front}
                </h3>
              </div>

              {/* Back: answer */}
              <div
                style={{
                  backfaceVisibility: 'hidden',
                  transform: 'rotateY(180deg)',
                }}
                className="absolute inset-0 rounded-3xl border-2 border-primary/20 bg-gradient-to-br from-primary/15 to-primary/15 flex flex-col justify-center text-center p-8"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-primary/90 mb-4">
                  Answer
                </p>
                <div className="text-[15px] sm:text-base leading-relaxed text-foreground whitespace-pre-line">
                  {current.back}
                </div>
              </div>
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex items-center justify-between max-w-2xl mx-auto gap-4">
        <button
          type="button"
          onClick={() => {
            setIndex((i) => Math.max(0, i - 1));
            setFlipped(false);
          }}
          disabled={index === 0}
          className="flex items-center gap-2 py-3 px-5 rounded-xl font-semibold text-sm bg-transparent border-0 text-foreground hover:bg-muted/50 transition-colors disabled:opacity-40 disabled:pointer-events-none"
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </button>
        <span className="text-sm font-medium text-muted-foreground tabular-nums">
          {index + 1} / {cards.length}
        </span>
        <button
          type="button"
          onClick={handleNext}
          className="flex items-center gap-2 py-3 px-5 rounded-xl font-semibold text-sm bg-primary text-primary-foreground hover:bg-primary-hover transition-colors"
        >
          {isLast ? 'Complete' : 'Next'}
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
