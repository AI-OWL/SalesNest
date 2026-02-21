'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Target, ThumbsDown, ThumbsUp, ChevronDown, Eye, Sparkles } from 'lucide-react';
import type { GamePlanBlock as GamePlanBlockType } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';
import { CTAButton } from './ReadBlockCard';

interface GamePlanBlockCardProps {
  block: GamePlanBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
}

export function GamePlanBlockCard({ block, isCompleted, onMarkComplete }: GamePlanBlockCardProps) {
  const [revealedSet, setRevealedSet] = useState<Set<number>>(new Set());
  const comparisons = block.content.comparisons ?? [];
  const allRevealed = revealedSet.size >= comparisons.length;

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<Target className="w-5 h-5 text-primary" />}
        title={block.title}
        isCompleted={isCompleted}
      />

      {/* Intro text with icon */}
      <div className="rounded-2xl p-6 flex items-start gap-4 bg-primary/5 border border-primary/10">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-primary/10 border border-primary/20">
          <Eye className="w-5 h-5 text-primary" />
        </div>
        <p className="text-[15px] leading-[1.7] pt-1 text-muted-foreground">
          Compare weak vs strong replies. Tap each to reveal the better approach.
        </p>
      </div>

      <div className="space-y-5">
        {comparisons.map((comp, i) => {
          const revealed = revealedSet.has(i);
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1, duration: 0.4 }}
              className="rounded-2xl overflow-hidden shadow-lg border-[1.5px] border-border bg-card"
            >
              {/* Bad reply section */}
              <div
                className={`px-6 py-5 flex items-start gap-4 bg-destructive/5 ${revealed ? 'border-b border-border' : ''}`}
              >
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 shadow-sm bg-destructive/10 border border-destructive/20">
                  <ThumbsDown className="w-5 h-5 text-destructive" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-destructive">
                      Weak reply
                    </p>
                    <div className="h-1 flex-1 rounded-full bg-destructive/20" />
                  </div>
                  <p className="text-sm leading-relaxed italic text-foreground">
                    &ldquo;{comp.badReply}&rdquo;
                  </p>
                </div>
              </div>

              {/* Good reply section */}
              <div
                className={`px-6 py-5 flex items-start gap-4 transition-all duration-300 ${revealed ? 'bg-success/5 border-l-4 border-l-success' : 'bg-muted/5 cursor-pointer hover:bg-muted/10'}`}
                onClick={() => !revealed && setRevealedSet((s) => new Set([...s, i]))}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 shadow-sm transition-all ${
                    revealed ? 'bg-success/10 border border-success/20' : 'bg-muted border border-border'
                  }`}
                >
                  <ThumbsUp className={`w-5 h-5 ${revealed ? 'text-success' : 'text-muted-foreground'}`} />
                </div>

                <div className="flex-1 min-w-0">
                  {revealed ? (
                    <AnimatePresence>
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4 }}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-success">
                            Strong reply
                          </p>
                          <div className="h-1 flex-1 rounded-full bg-success/20" />
                          <Sparkles className="w-3 h-3 text-success" />
                        </div>
                        <p className="text-sm leading-relaxed italic mb-3 text-foreground">
                          &ldquo;{comp.goodReply}&rdquo;
                        </p>
                        {comp.why && (
                          <div className="p-3 rounded-xl mt-3 bg-success/5 border border-success/10">
                            <p className="text-xs leading-relaxed flex items-start gap-2 text-muted-foreground">
                              <span className="text-sm flex-shrink-0">💡</span>
                              <span>{comp.why}</span>
                            </p>
                          </div>
                        )}
                      </motion.div>
                    </AnimatePresence>
                  ) : (
                    <button className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-bold transition-all hover:scale-105 active:scale-95 shadow-sm bg-success/10 text-success border-[1.5px] border-success/20">
                      <ChevronDown className="w-4 h-4" />
                      <span className="text-sm">Reveal strong reply</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Progress indicator */}
      {!allRevealed && (
        <div className="rounded-xl p-4 flex items-center justify-between bg-primary/5 border border-primary/10">
          <span className="text-sm font-medium text-muted-foreground">
            {revealedSet.size} of {comparisons.length} revealed
          </span>
          <div className="flex gap-1.5">
            {comparisons.map((_, i) => (
              <div
                key={i}
                className={`w-2 h-2 rounded-full transition-all ${revealedSet.has(i) ? 'bg-success' : 'bg-muted'}`}
              />
            ))}
          </div>
        </div>
      )}

      {!isCompleted && (
        <CTAButton
          onClick={onMarkComplete}
          label={allRevealed ? 'Got it — Continue' : 'Skip & Continue'}
        />
      )}
    </div>
  );
}
