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
  const tip = block.content.tip;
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
        <motion.h2
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-2xl sm:text-3xl font-bold text-foreground mb-2 leading-[1.35]"
        >
          {block.title}
        </motion.h2>
        {tip && (
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="text-sm text-foreground/80 leading-loose mb-6"
          >
            {tip}
          </motion.p>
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
                className="relative w-full min-h-[300px] sm:min-h-[340px]"
              >
                {/* Front: question — red glassmorphism */}
                <div
                  style={{ backfaceVisibility: 'hidden' }}
                  className={cn(
                    'absolute inset-0 rounded-2xl flex flex-col justify-center text-center p-8 border-2 backdrop-blur-xl',
                    darkMode
                      ? 'bg-primary/20 border-primary/50 shadow-[0_0_24px_hsl(var(--primary)/0.25)]'
                      : 'bg-primary/10 border-primary/40'
                  )}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-4">
                    Question • Tap to flip
                  </p>
                  <h3 className="text-lg sm:text-xl font-bold text-foreground leading-relaxed">
                    {current.front}
                  </h3>
                </div>

                {/* Back: answer — red glassmorphism */}
                <div
                  style={{
                    backfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                  }}
                  className={cn(
                    'absolute inset-0 rounded-2xl flex flex-col justify-center text-center p-8 border-2 backdrop-blur-xl',
                    darkMode
                      ? 'bg-primary/25 border-primary/60 shadow-[0_0_28px_hsl(var(--primary)/0.35),inset_0_0_0_1px_hsl(var(--primary)/0.2)]'
                      : 'bg-primary/15 border-primary/50 shadow-[0_0_20px_hsl(var(--primary)/0.2)]'
                  )}
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-white/95 mb-4">
                    Answer
                  </p>
                  <div className="text-[15px] sm:text-base leading-loose text-white whitespace-pre-line">
                    {current.back}
                  </div>
                </div>
              </motion.div>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="flex items-center justify-between max-w-2xl mx-auto gap-4 mt-8">
          <button
            type="button"
            onClick={() => {
              setIndex((i) => Math.max(0, i - 1));
              setFlipped(false);
            }}
            disabled={index === 0}
            className={cn(
              'flex items-center gap-2 py-3.5 px-5 rounded-xl font-semibold text-sm text-white transition-all disabled:opacity-40 disabled:pointer-events-none',
              darkMode
                ? 'bg-teal-500/90 border-2 border-teal-400 shadow-[0_0_16px_hsl(173_80%_40%_/_0.35)] hover:bg-teal-500'
                : 'bg-teal-500 border-2 border-teal-400 text-white hover:bg-teal-600'
            )}
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>
          <span className="text-sm font-medium text-foreground tabular-nums">
            {index + 1} / {cards.length}
          </span>
          <button
            type="button"
            onClick={handleNext}
            className={cn(
              'flex items-center gap-2 py-3.5 px-5 rounded-xl font-semibold text-sm text-white transition-all',
              darkMode
                ? 'bg-primary border-2 border-primary shadow-[0_0_16px_hsl(var(--primary)/0.4)] hover:opacity-90'
                : 'bg-primary text-primary-foreground hover:bg-primary/90'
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
