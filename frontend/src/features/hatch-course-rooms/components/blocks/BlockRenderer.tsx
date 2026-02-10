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

const STEP_TYPE_META: Record<string, { label: string; icon: string; color: string }> = {
  intro: { label: 'Introduction', icon: '👋', color: '#8b5cf6' },
  read: { label: 'Intel', icon: '🔍', color: '#8b5cf6' },
  game_plan: { label: 'Game Plan', icon: '⚔️', color: '#d946ef' },
  quiz: { label: 'Checkpoint', icon: '🎲', color: '#f59e0b' },
  interactive_call: { label: 'The Call', icon: '📞', color: '#10b981' },
  reflection: { label: 'What Happened', icon: '💭', color: '#6366f1' },
  debrief: { label: 'What Happened', icon: '📊', color: '#6366f1' },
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
}: {
  block: Block;
  blockIndex: number;
  totalBlocks: number;
  isCompleted: boolean;
  onMarkComplete: () => void;
  onClose: () => void;
}) {
  const meta = STEP_TYPE_META[block.type] ?? { label: block.type, icon: '📄', color: '#8b5cf6' };

  return (
    <motion.div
      className="fixed inset-0 z-[200] flex flex-col"
      style={{ background: 'linear-gradient(160deg, #0f0b2e 0%, #1a1650 40%, #231e5c 100%)' }}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      transition={{ duration: 0.3 }}
    >
      {/* Top bar */}
      <div
        className="flex items-center justify-between px-6 py-4 shrink-0"
        style={{ borderBottom: '1px solid rgba(139,92,246,0.15)' }}
      >
        <button
          onClick={onClose}
          className="flex items-center gap-2 text-sm font-semibold transition-colors hover:text-white"
          style={{ color: 'rgba(167,139,250,0.8)' }}
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Floors
        </button>

        <div className="flex items-center gap-3">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-sm"
            style={{ background: `${meta.color}20`, border: `1px solid ${meta.color}30` }}
          >
            {meta.icon}
          </div>
          <span className="text-sm font-bold text-white">{meta.label}</span>
          <span className="text-xs font-medium" style={{ color: 'rgba(139,92,246,0.6)' }}>
            Step {blockIndex + 1} of {totalBlocks}
          </span>
        </div>

        <button
          onClick={onClose}
          className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors hover:bg-white/10"
          style={{ color: 'rgba(167,139,250,0.6)' }}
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
              // Auto-close after a brief delay so user sees the completion
              setTimeout(onClose, 400);
            }}
            darkMode={true}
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
      <div
        className="min-h-screen"
        style={{ background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #3730a3 100%)' }}
      >
        <div className="max-w-7xl mx-auto px-4 pt-6 pb-12">
          {/* Back button */}
          {onBack && (
            <button
              onClick={onBack}
              className="flex items-center gap-2 text-sm font-semibold mb-6 px-4 py-2.5 rounded-xl transition-all hover:bg-white/10"
              style={{
                color: 'rgba(196,181,253,0.9)',
                border: '1px solid rgba(139,92,246,0.25)',
                background: 'rgba(139,92,246,0.08)',
              }}
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Map
            </button>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8">
            {/* ── Main: Building Interior ── */}
            <div
              className="rounded-3xl overflow-hidden border p-8 lg:p-10"
              style={{
                background: 'linear-gradient(to bottom, rgba(30,27,75,0.6), rgba(49,46,129,0.8))',
                borderColor: 'rgba(139,92,246,0.25)',
                backdropFilter: 'blur(20px)',
              }}
            >
              {/* Title */}
              <div className="text-center mb-10">
                <h1 className="text-3xl font-extrabold mb-2 bg-gradient-to-r from-purple-300 to-pink-300 bg-clip-text text-transparent">
                  🏢 Mission in Progress
                </h1>
                <p className="text-sm" style={{ color: 'rgba(196,181,253,0.6)' }}>
                  Explore each floor to complete your mission
                </p>
              </div>

              {/* Floors */}
              <div className="relative">
                {/* Elevator shaft */}
                <div
                  className="absolute left-0 top-0 bottom-0 w-16 rounded-xl overflow-hidden hidden lg:block"
                  style={{
                    background: 'linear-gradient(to bottom, rgba(139,92,246,0.15), rgba(139,92,246,0.3))',
                    border: '1.5px solid rgba(139,92,246,0.4)',
                  }}
                >
                  {/* Cable */}
                  <div
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-full"
                    style={{ background: 'repeating-linear-gradient(to bottom, rgba(255,255,255,0.2) 0px, rgba(255,255,255,0.2) 4px, transparent 4px, transparent 8px)' }}
                  />
                  {/* Elevator car */}
                  <motion.div
                    className="absolute left-1/2 -translate-x-1/2 w-11 h-16 rounded-lg flex items-center justify-center text-xl"
                    style={{
                      background: 'linear-gradient(135deg, #8b5cf6, #a78bfa)',
                      boxShadow: '0 8px 24px rgba(139,92,246,0.5)',
                    }}
                    animate={{ top: `${(safeIndex / Math.max(blocks.length - 1, 1)) * 85}%` }}
                    transition={{ duration: 0.8, ease: 'easeInOut' }}
                  >
                    🛗
                  </motion.div>
                </div>

                {/* Floor cards */}
                <div className="lg:ml-28 space-y-6">
                  {blocks.map((block, index) => {
                    const bid = getBlockId(block);
                    const isDone = completedBlockIds.has(bid);
                    const isCurrent = index === safeIndex;
                    const isLocked = index > safeIndex;
                    const blockMeta = STEP_TYPE_META[block.type] ?? { label: block.type, icon: '📄', color: '#8b5cf6' };

                    return (
                      <motion.div
                        key={bid}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.06 }}
                        className="relative"
                      >
                        {/* Connector line to elevator */}
                        <div
                          className="absolute -left-28 top-1/2 -translate-y-1/2 w-24 h-px hidden lg:block"
                          style={{ background: `linear-gradient(to right, transparent, ${blockMeta.color}60)` }}
                        />

                        {/* Floor number */}
                        <div
                          className="absolute -left-28 top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold text-white shadow-lg hidden lg:flex"
                          style={{
                            background: isDone
                              ? 'linear-gradient(135deg, #10b981, #059669)'
                              : isCurrent
                                ? 'linear-gradient(135deg, #06b6d4, #0891b2)'
                                : 'linear-gradient(135deg, #6d28d9, #7c3aed)',
                            boxShadow: isCurrent ? '0 0 20px rgba(6,182,212,0.4)' : isDone ? '0 0 16px rgba(16,185,129,0.3)' : 'none',
                          }}
                        >
                          {isDone ? '✓' : index + 1}
                        </div>

                        {/* Floor card */}
                        <div
                          className={`rounded-2xl p-5 transition-all duration-300 ${isLocked ? 'opacity-40' : ''}`}
                          style={{
                            background: isDone
                              ? 'rgba(16,185,129,0.08)'
                              : isCurrent
                                ? 'rgba(6,182,212,0.1)'
                                : 'rgba(255,255,255,0.03)',
                            border: `1.5px solid ${isDone ? 'rgba(16,185,129,0.4)' : isCurrent ? 'rgba(6,182,212,0.5)' : 'rgba(139,92,246,0.2)'}`,
                            boxShadow: isCurrent ? '0 0 32px rgba(6,182,212,0.15)' : 'none',
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4">
                              {/* Icon */}
                              <div
                                className="w-12 h-12 rounded-xl flex items-center justify-center text-xl shrink-0"
                                style={{ background: `${blockMeta.color}20`, border: `1.5px solid ${blockMeta.color}35` }}
                              >
                                {blockMeta.icon}
                              </div>
                              {/* Info */}
                              <div>
                                <h3 className="text-base font-bold text-white">{blockMeta.label}</h3>
                                <p className="text-xs font-medium" style={{ color: 'rgba(196,181,253,0.5)' }}>
                                  Step {index + 1} of {blocks.length}
                                </p>
                              </div>
                            </div>

                            {/* Status + Action */}
                            <div className="flex items-center gap-3">
                              {isDone && (
                                <span
                                  className="text-[11px] font-bold px-3 py-1.5 rounded-full"
                                  style={{ background: 'rgba(16,185,129,0.15)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.25)' }}
                                >
                                  ✓ Done
                                </span>
                              )}
                              {isCurrent && !isDone && (
                                <motion.span
                                  className="text-[11px] font-bold px-3 py-1.5 rounded-full"
                                  style={{ background: 'rgba(6,182,212,0.15)', color: '#67e8f9', border: '1px solid rgba(6,182,212,0.3)' }}
                                  animate={{ opacity: [0.7, 1, 0.7] }}
                                  transition={{ duration: 2, repeat: Infinity }}
                                >
                                  👋 You are here
                                </motion.span>
                              )}
                              {isLocked && (
                                <span className="text-[11px] font-semibold px-3 py-1.5 rounded-full" style={{ color: 'rgba(255,255,255,0.3)' }}>
                                  🔒 Locked
                                </span>
                              )}

                              {!isLocked && (
                                <button
                                  onClick={() => setFocusedBlockIndex(index)}
                                  className="text-sm font-bold px-5 py-2.5 rounded-xl text-white transition-all hover:translate-y-[-1px] active:translate-y-[1px]"
                                  style={{
                                    background: isCurrent && !isDone
                                      ? `linear-gradient(135deg, ${blockMeta.color}, ${blockMeta.color}cc)`
                                      : 'rgba(139,92,246,0.2)',
                                    border: `1px solid ${isCurrent && !isDone ? `${blockMeta.color}80` : 'rgba(139,92,246,0.3)'}`,
                                    boxShadow: isCurrent && !isDone ? `0 4px 16px ${blockMeta.color}30` : 'none',
                                  }}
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

            {/* ── Sidebar ── */}
            <div className="space-y-6 lg:sticky lg:top-6 self-start">
              {/* Progress */}
              <div
                className="rounded-2xl p-5"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  backdropFilter: 'blur(20px)',
                  border: '1px solid rgba(139,92,246,0.2)',
                }}
              >
                <h3 className="text-base font-bold text-white mb-4">Mission Progress</h3>
                <div className="mb-3">
                  <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.08)' }}>
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: 'linear-gradient(90deg, #8b5cf6, #a78bfa)' }}
                      initial={{ width: 0 }}
                      animate={{ width: `${(completedBlockIds.size / blocks.length) * 100}%` }}
                      transition={{ duration: 0.5 }}
                    />
                  </div>
                  <p className="text-xs font-semibold mt-2 text-right" style={{ color: 'rgba(196,181,253,0.6)' }}>
                    {completedBlockIds.size} / {blocks.length} completed
                  </p>
                </div>

                <div className="space-y-1">
                  {blocks.map((block, index) => {
                    const bid = getBlockId(block);
                    const isDone = completedBlockIds.has(bid);
                    const isCurrent = index === safeIndex;
                    const blockMeta = STEP_TYPE_META[block.type] ?? { label: block.type, color: '#8b5cf6' };

                    return (
                      <div
                        key={bid}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg"
                        style={{
                          background: isCurrent ? 'rgba(6,182,212,0.08)' : isDone ? 'rgba(16,185,129,0.06)' : 'transparent',
                        }}
                      >
                        <div
                          className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                          style={{
                            background: isDone ? 'linear-gradient(135deg, #10b981, #059669)' : 'transparent',
                            border: `1.5px solid ${isDone ? '#10b981' : isCurrent ? '#06b6d4' : 'rgba(139,92,246,0.3)'}`,
                          }}
                        >
                          {isDone && <span className="text-white text-[10px] font-bold">✓</span>}
                        </div>
                        <span
                          className="text-sm font-medium"
                          style={{ color: isDone ? 'rgba(110,231,183,0.9)' : isCurrent ? 'rgba(103,232,249,0.9)' : 'rgba(255,255,255,0.5)' }}
                        >
                          {blockMeta.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Tips */}
              <div
                className="rounded-2xl p-5"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  backdropFilter: 'blur(20px)',
                  border: '1px solid rgba(139,92,246,0.2)',
                }}
              >
                <h3 className="text-base font-bold text-white mb-3">💡 Quick Tips</h3>
                <div className="space-y-2 text-sm" style={{ color: 'rgba(196,181,253,0.6)' }}>
                  <p>• Enter each room to complete the step</p>
                  <p>• Rooms unlock in order as you progress</p>
                  <p>• Review completed rooms anytime</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Full-screen block focus view ── */}
      <AnimatePresence>
        {focusedBlockIndex !== null && (
          <BlockFocusView
            block={blocks[focusedBlockIndex]}
            blockIndex={focusedBlockIndex}
            totalBlocks={blocks.length}
            isCompleted={completedBlockIds.has(getBlockId(blocks[focusedBlockIndex]))}
            onMarkComplete={() => handleMarkComplete(getBlockId(blocks[focusedBlockIndex]))}
            onClose={() => setFocusedBlockIndex(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}