'use client';

import { useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, X } from 'lucide-react';
import {
  isIntroBlock,
  isReadBlock,
  isGamePlanBlock,
  isQuizBlock,
  isInteractiveCallBlock,
  isReflectionBlock,
  isDebriefBlock,
  getBlockId,
  type Block,
} from '../../types';
import { IntroBlockCard } from './IntroBlockCard';
import { ReadBlockCard } from './ReadBlockCard';
import { GamePlanBlockCard } from './GamePlanBlockCard';
import { QuizBlockCard } from './QuizBlockCard';
import { InteractiveCallBlockCard } from './InteractiveCallBlockCard';
import { ReflectionBlockCard } from './ReflectionBlockCard';
import { DebriefBlockCard } from './DebriefBlockCard';

const STEP_TYPE_META: Record<string, { label: string; icon: string }> = {
  intro: { label: 'Introduction', icon: '👋' },
  read: { label: 'Intel', icon: '🔍' },
  game_plan: { label: 'Game Plan', icon: '⚔️' },
  quiz: { label: 'Checkpoint', icon: '🎲' },
  interactive_call: { label: 'The Call', icon: '📞' },
  reflection: { label: 'What Happened', icon: '💭' },
  debrief: { label: 'What Happened', icon: '📊' },
};

export interface BlockRendererProps {
  blocks: Block[];
  currentBlockIndex: number;
  completedBlockIds: Set<string>;
  onBlockComplete: (blockId: string) => void;
  onBack?: () => void;
  courseId: string;
  moduleId: string;
  darkMode?: boolean;
}

/* ═══════════════════════════════════════════
   Renders a single block's card by type
   ═══════════════════════════════════════════ */
function RenderBlockCard({
  block,
  isCompleted,
  onMarkComplete,
  darkMode,
}: {
  block: Block;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode: boolean;
}) {
  if (isIntroBlock(block)) return <IntroBlockCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isReadBlock(block)) return <ReadBlockCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isGamePlanBlock(block)) return <GamePlanBlockCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isQuizBlock(block)) return <QuizBlockCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isInteractiveCallBlock(block)) return <InteractiveCallBlockCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isReflectionBlock(block)) return <ReflectionBlockCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isDebriefBlock(block)) return <DebriefBlockCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  return null;
}

/* ═══════════════════════════════════════════
   FULL-SCREEN BLOCK VIEW
   Opens when user clicks "Enter Room"
   ═══════════════════════════════════════════ */
function BlockFocusView({
  block,
  blockIndex,
  totalBlocks,
  isCompleted,
  onMarkComplete,
  onClose,
  darkMode,
}: {
  block: Block;
  blockIndex: number;
  totalBlocks: number;
  isCompleted: boolean;
  onMarkComplete: () => void;
  onClose: () => void;
  darkMode: boolean;
}) {
  const meta = STEP_TYPE_META[block.type] ?? { label: block.type, icon: '📄' };

  return (
    <motion.div
      className="fixed inset-0 z-[200] flex flex-col bg-background"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      transition={{ duration: 0.3 }}
    >
      {/* Top bar */}
      <div className="flex items-center justify-between px-6 py-4 shrink-0 border-b border-border">
        <button
          onClick={onClose}
          className="flex items-center gap-2 text-sm font-semibold text-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Floors
        </button>

        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm bg-primary/10 border border-primary/20">
            {meta.icon}
          </div>
          <span className="text-sm font-bold text-foreground">{meta.label}</span>
          <span className="text-xs font-medium text-muted-foreground">
            Step {blockIndex + 1} of {totalBlocks}
          </span>
        </div>

        <button
          onClick={onClose}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-muted-foreground transition-colors hover:bg-muted"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-6 py-10">
          <RenderBlockCard
            block={block}
            isCompleted={isCompleted}
            onMarkComplete={() => {
              onMarkComplete();
              setTimeout(onClose, 400);
            }}
            darkMode={darkMode}
          />
        </div>
      </div>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════
   MAIN BLOCK RENDERER — Floor Overview
   ═══════════════════════════════════════════ */
export function BlockRenderer({
  blocks,
  currentBlockIndex,
  completedBlockIds,
  onBlockComplete,
  onBack,
  courseId,
  moduleId,
  darkMode = false,
}: BlockRendererProps) {
  const [focusedBlockIndex, setFocusedBlockIndex] = useState<number | null>(null);

  const handleMarkComplete = useCallback(
    (blockId: string) => {
      onBlockComplete(blockId);
    },
    [onBlockComplete],
  );

  if (blocks.length === 0) return null;

  const safeIndex = Math.min(Math.max(0, currentBlockIndex), blocks.length - 1);

  return (
    <>
      {/* ── Floor Overview (the building interior) ── */}
      <div className={darkMode ? 'dark' : ''}>
        <div className="min-h-screen bg-background">
          <div className="max-w-7xl mx-auto px-4 pt-6 pb-12">
            {onBack && (
              <button
                onClick={onBack}
                className="flex items-center gap-2 text-sm font-semibold mb-6 px-4 py-2.5 rounded-xl border border-primary/25 bg-primary/10 text-foreground transition-all hover:bg-primary/20"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Map
              </button>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8">
              <div className="rounded-3xl overflow-hidden border border-border bg-card p-8 lg:p-10 backdrop-blur-sm">
                <div className="text-center mb-10">
                  <h1 className="text-3xl font-extrabold mb-2 text-foreground">
                    🏢 Mission in Progress
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    Explore each floor to complete your mission
                  </p>
                </div>

                <div className="relative">
                  <div className="absolute left-0 top-0 bottom-0 w-16 rounded-xl overflow-hidden hidden lg:block border border-primary/30 bg-primary/20">
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-full bg-primary/30" />
                    <motion.div
                      className="absolute left-1/2 -translate-x-1/2 w-11 h-16 rounded-lg flex items-center justify-center text-xl bg-primary text-primary-foreground shadow-lg"
                      animate={{ top: `${(safeIndex / Math.max(blocks.length - 1, 1)) * 85}%` }}
                      transition={{ duration: 0.8, ease: 'easeInOut' }}
                    >
                      🛗
                    </motion.div>
                  </div>

                  <div className="lg:ml-28 space-y-6">
                    {blocks.map((block, index) => {
                      const bid = getBlockId(block);
                      const isDone = completedBlockIds.has(bid);
                      const isCurrent = index === safeIndex;
                      const isLocked = index > safeIndex;
                      const blockMeta = STEP_TYPE_META[block.type] ?? { label: block.type, icon: '📄' };

                      return (
                        <motion.div
                          key={bid}
                          initial={{ opacity: 0, x: -12 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: index * 0.06 }}
                          className="relative"
                        >
                          <div className="absolute -left-28 top-1/2 -translate-y-1/2 w-24 h-px hidden lg:block bg-gradient-to-r from-transparent to-primary/40" />

                          <div
                            className={`absolute -left-28 top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold text-primary-foreground shadow-lg hidden lg:flex ${
                              isDone ? 'bg-success' : isCurrent ? 'bg-accent' : 'bg-primary'
                            }`}
                          >
                            {isDone ? '✓' : index + 1}
                          </div>

                          <div
                            className={`rounded-2xl p-5 transition-all duration-300 border ${
                              isLocked ? 'opacity-40' : ''
                            } ${
                              isDone
                                ? 'bg-success/10 border-success/40'
                                : isCurrent
                                  ? 'bg-accent/10 border-accent/50 shadow-[0_0_32px_hsl(var(--accent)/0.15)]'
                                  : 'bg-muted/5 border-primary/20'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-4">
                                <div className="w-12 h-12 rounded-xl flex items-center justify-center text-xl shrink-0 bg-primary/10 border border-primary/20">
                                  {blockMeta.icon}
                                </div>
                                <div>
                                  <h3 className="text-base font-bold text-foreground">{blockMeta.label}</h3>
                                  <p className="text-xs font-medium text-muted-foreground">
                                    Step {index + 1} of {blocks.length}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                {isDone && (
                                  <span className="text-[11px] font-bold px-3 py-1.5 rounded-full bg-success/15 text-success border border-success/25">
                                    ✓ Done
                                  </span>
                                )}
                                {isCurrent && !isDone && (
                                  <motion.span
                                    className="text-[11px] font-bold px-3 py-1.5 rounded-full bg-accent/15 text-accent border border-accent/30"
                                    animate={{ opacity: [0.7, 1, 0.7] }}
                                    transition={{ duration: 2, repeat: Infinity }}
                                  >
                                    👋 You are here
                                  </motion.span>
                                )}
                                {isLocked && (
                                  <span className="text-[11px] font-semibold px-3 py-1.5 rounded-full text-muted-foreground">
                                    🔒 Locked
                                  </span>
                                )}

                                {!isLocked && (
                                  <button
                                    onClick={() => setFocusedBlockIndex(index)}
                                    className={`text-sm font-bold px-5 py-2.5 rounded-xl transition-all hover:translate-y-[-1px] active:translate-y-[1px] ${
                                      isCurrent && !isDone
                                        ? 'bg-primary text-primary-foreground border border-primary shadow-md'
                                        : 'bg-primary/20 text-foreground border border-primary/30 hover:bg-primary/30'
                                    }`}
                                  >
                                    {isDone ? 'Review' : 'Enter Room'} →
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-6 lg:sticky lg:top-6 self-start">
                <div className="rounded-2xl p-5 border border-border bg-card backdrop-blur-sm">
                  <h3 className="text-base font-bold text-foreground mb-4">Mission Progress</h3>
                  <div className="mb-3">
                    <div className="w-full h-2 rounded-full overflow-hidden bg-muted">
                      <motion.div
                        className="h-full rounded-full bg-primary"
                        initial={{ width: 0 }}
                        animate={{ width: `${(completedBlockIds.size / blocks.length) * 100}%` }}
                        transition={{ duration: 0.5 }}
                      />
                    </div>
                    <p className="text-xs font-semibold mt-2 text-right text-muted-foreground">
                      {completedBlockIds.size} / {blocks.length} completed
                    </p>
                  </div>

                  <div className="space-y-1">
                    {blocks.map((block, index) => {
                      const bid = getBlockId(block);
                      const isDone = completedBlockIds.has(bid);
                      const isCurrent = index === safeIndex;
                      const blockMeta = STEP_TYPE_META[block.type] ?? { label: block.type };

                      return (
                        <div
                          key={bid}
                          className={`flex items-center gap-3 px-3 py-2.5 rounded-lg ${
                            isCurrent ? 'bg-accent/10' : isDone ? 'bg-success/5' : ''
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                              isDone ? 'bg-success border-success' : isCurrent ? 'border-accent bg-accent/10' : 'border-primary/30'
                            }`}
                          >
                            {isDone && <span className="text-primary-foreground text-[10px] font-bold">✓</span>}
                          </div>
                          <span
                            className={`text-sm font-medium ${
                              isDone ? 'text-success' : isCurrent ? 'text-accent' : 'text-muted-foreground'
                            }`}
                          >
                            {blockMeta.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl p-5 border border-border bg-card backdrop-blur-sm">
                  <h3 className="text-base font-bold text-foreground mb-3">💡 Quick Tips</h3>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p>• Enter each room to complete the step</p>
                    <p>• Rooms unlock in order as you progress</p>
                    <p>• Review completed rooms anytime</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {focusedBlockIndex !== null && (
          <BlockFocusView
            block={blocks[focusedBlockIndex]}
            blockIndex={focusedBlockIndex}
            totalBlocks={blocks.length}
            isCompleted={completedBlockIds.has(getBlockId(blocks[focusedBlockIndex]))}
            onMarkComplete={() => handleMarkComplete(getBlockId(blocks[focusedBlockIndex]))}
            onClose={() => setFocusedBlockIndex(null)}
            darkMode={darkMode}
          />
        )}
      </AnimatePresence>
    </>
  );
}