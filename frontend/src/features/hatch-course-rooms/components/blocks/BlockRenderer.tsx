'use client';

import { useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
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
  courseId: string;
  moduleId: string;
  darkMode?: boolean;
}

export function BlockRenderer({
  blocks,
  currentBlockIndex,
  completedBlockIds,
  onBlockComplete,
  darkMode = false,
}: BlockRendererProps) {
  const handleMarkComplete = useCallback(
    (blockId: string) => {
      onBlockComplete(blockId);
    },
    [onBlockComplete],
  );

  const handleFloorClick = useCallback((index: number) => {
    // Navigate to that floor/block
    const blockId = getBlockId(blocks[index]);
    if (!completedBlockIds.has(blockId) && index <= currentBlockIndex) {
      // Allow clicking on current or previous blocks
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [blocks, completedBlockIds, currentBlockIndex]);

  if (blocks.length === 0) return null;

  const safeIndex = Math.min(Math.max(0, currentBlockIndex), blocks.length - 1);
  const currentBlock = blocks[safeIndex];
  const blockId = getBlockId(currentBlock);
  const isCompleted = completedBlockIds.has(blockId);
  const meta = STEP_TYPE_META[currentBlock.type] ?? { label: currentBlock.type, icon: '📄', color: '#8b5cf6' };

  return (
    <div className="min-h-screen" style={{ 
      background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #3730a3 100%)'
    }}>
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_350px] gap-8">
          {/* Main Building Interior */}
          <div 
            className="rounded-3xl overflow-hidden border p-8 lg:p-12"
            style={{
              background: 'linear-gradient(to bottom, rgba(30, 27, 75, 0.6), rgba(49, 46, 129, 0.8))',
              borderColor: 'rgba(139, 92, 246, 0.3)',
              backdropFilter: 'blur(20px)',
            }}
          >
            {/* Building Title */}
            <div className="text-center mb-12">
              <h1 className="text-4xl font-bold mb-3 bg-gradient-to-r from-purple-300 to-pink-300 bg-clip-text text-transparent">
                🏢 Mission in Progress
              </h1>
              <p className="text-purple-200/70">Explore each floor to complete your mission</p>
            </div>

            {/* Building Interior */}
            <div className="relative min-h-[800px]">
              {/* Elevator Shaft */}
              <div 
                className="absolute left-0 top-0 bottom-0 w-20 rounded-xl overflow-hidden hidden lg:block"
                style={{
                  background: 'linear-gradient(to bottom, rgba(139, 92, 246, 0.2), rgba(139, 92, 246, 0.4))',
                  border: '2px solid rgba(139, 92, 246, 0.5)',
                }}
              >
                {/* Elevator Cable */}
                <div 
                  className="absolute top-0 left-1/2 transform -translate-x-1/2 w-0.5 h-full"
                  style={{
                    background: 'repeating-linear-gradient(to bottom, rgba(255, 255, 255, 0.3) 0px, rgba(255, 255, 255, 0.3) 4px, transparent 4px, transparent 8px)'
                  }}
                />
                
                {/* Animated Elevator Car */}
                <motion.div
                  className="absolute left-1/2 transform -translate-x-1/2 w-14 h-20 rounded-lg flex items-center justify-center text-3xl shadow-2xl"
                  style={{
                    background: 'linear-gradient(135deg, #8b5cf6, #a78bfa)',
                    boxShadow: '0 10px 30px rgba(139, 92, 246, 0.5)',
                  }}
                  animate={{
                    top: `${(safeIndex / Math.max(blocks.length - 1, 1)) * 85}%`
                  }}
                  transition={{
                    duration: 1,
                    ease: 'easeInOut'
                  }}
                >
                  🛗
                </motion.div>
              </div>

              {/* Floors Container */}
              <div className="lg:ml-32 space-y-16">
                {blocks.map((block, index) => {
                  const bid = getBlockId(block);
                  const isDone = completedBlockIds.has(bid);
                  const isCurrent = index === safeIndex;
                  const isLocked = index > safeIndex;
                  const blockMeta = STEP_TYPE_META[block.type] ?? { label: block.type, icon: '📄', color: '#8b5cf6' };

                  return (
                    <motion.div
                      key={bid}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.1 }}
                      className="relative"
                    >
                      {/* Connector Line to Elevator */}
                      <div 
                        className="absolute -left-32 top-1/2 transform -translate-y-1/2 w-28 h-0.5 hidden lg:block"
                        style={{
                          background: `linear-gradient(to right, transparent, ${blockMeta.color}80)`
                        }}
                      />

                      {/* Floor Number Badge */}
                      <div 
                        className="absolute -left-32 top-1/2 transform -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold text-white border-3 shadow-lg hidden lg:flex"
                        style={{
                          background: isDone 
                            ? 'linear-gradient(135deg, #10b981, #059669)'
                            : isCurrent
                            ? 'linear-gradient(135deg, #06b6d4, #0891b2)'
                            : 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
                          borderColor: 'rgba(139, 92, 246, 0.3)',
                          boxShadow: '0 0 20px rgba(139, 92, 246, 0.4)',
                        }}
                      >
                        {index + 1}
                      </div>

                      {/* Floor/Room Card */}
                      <motion.div
                        className={`rounded-2xl p-8 transition-all duration-300 ${
                          isLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                        }`}
                        style={{
                          background: isDone
                            ? 'rgba(16, 185, 129, 0.1)'
                            : isCurrent
                            ? 'rgba(6, 182, 212, 0.15)'
                            : 'rgba(255, 255, 255, 0.05)',
                          border: `2px solid ${
                            isDone
                              ? 'rgba(16, 185, 129, 0.6)'
                              : isCurrent
                              ? 'rgba(6, 182, 212, 0.8)'
                              : 'rgba(139, 92, 246, 0.3)'
                          }`,
                          backdropFilter: 'blur(10px)',
                          boxShadow: isCurrent ? '0 0 40px rgba(6, 182, 212, 0.3)' : 'none',
                        }}
                        whileHover={!isLocked ? { 
                          x: 10, 
                          scale: 1.02,
                          boxShadow: `0 10px 40px ${blockMeta.color}40`
                        } : {}}
                        onClick={() => !isLocked && handleFloorClick(index)}
                      >
                        {/* Floor Header */}
                        <div className="flex items-center gap-4 mb-6">
                          {/* Current Badge */}
                          {isCurrent && (
                            <motion.div
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold text-white"
                              style={{
                                background: 'rgba(6, 182, 212, 0.3)',
                              }}
                              animate={{ opacity: [0.7, 1, 0.7] }}
                              transition={{ duration: 2, repeat: Infinity }}
                            >
                              👋 You are here
                            </motion.div>
                          )}

                          {/* Completed Badge */}
                          {isDone && (
                            <div 
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold text-white"
                              style={{ background: 'rgba(16, 185, 129, 0.3)' }}
                            >
                              ✓ Completed
                            </div>
                          )}

                          {/* Locked Badge */}
                          {isLocked && (
                            <div 
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold"
                              style={{ 
                                background: 'rgba(107, 114, 128, 0.2)',
                                color: 'rgba(255, 255, 255, 0.5)'
                              }}
                            >
                              🔒 Locked
                            </div>
                          )}
                        </div>

                        <div className="flex items-start gap-4 mb-4">
                          {/* Icon */}
                          <div 
                            className="w-14 h-14 rounded-xl flex items-center justify-center text-2xl flex-shrink-0"
                            style={{
                              background: `${blockMeta.color}30`,
                              border: `2px solid ${blockMeta.color}50`,
                            }}
                          >
                            {blockMeta.icon}
                          </div>

                          {/* Info */}
                          <div className="flex-1">
                            <h3 className="text-xl font-bold text-white mb-1">
                              {blockMeta.label}
                            </h3>
                            <p className="text-purple-300 text-sm font-medium">
                              Step {index + 1} of {blocks.length}
                            </p>
                          </div>
                        </div>

                        {/* Current Block Content - Only show for current floor */}
                        {isCurrent && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.3 }}
                            className="mt-6"
                          >
                            <div 
                              className="rounded-xl p-6"
                              style={{
                                background: 'rgba(0, 0, 0, 0.2)',
                                border: '1px solid rgba(139, 92, 246, 0.3)',
                              }}
                            >
                              <AnimatePresence mode="wait">
                                <motion.div
                                  key={blockId}
                                  initial={{ opacity: 0, y: 12 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: -8 }}
                                  transition={{ duration: 0.3, ease: 'easeOut' }}
                                >
                                  {isIntroBlock(currentBlock) && (
                                    <IntroBlockCard
                                      block={currentBlock}
                                      isCompleted={isCompleted}
                                      onMarkComplete={() => handleMarkComplete(blockId)}
                                      darkMode={true}
                                    />
                                  )}
                                  {isReadBlock(currentBlock) && (
                                    <ReadBlockCard
                                      block={currentBlock}
                                      isCompleted={isCompleted}
                                      onMarkComplete={() => handleMarkComplete(blockId)}
                                      darkMode={true}
                                    />
                                  )}
                                  {isGamePlanBlock(currentBlock) && (
                                    <GamePlanBlockCard
                                      block={currentBlock}
                                      isCompleted={isCompleted}
                                      onMarkComplete={() => handleMarkComplete(blockId)}
                                      darkMode={true}
                                    />
                                  )}
                                  {isQuizBlock(currentBlock) && (
                                    <QuizBlockCard
                                      block={currentBlock}
                                      isCompleted={isCompleted}
                                      onMarkComplete={() => handleMarkComplete(blockId)}
                                      darkMode={true}
                                    />
                                  )}
                                  {isInteractiveCallBlock(currentBlock) && (
                                    <InteractiveCallBlockCard
                                      block={currentBlock}
                                      isCompleted={isCompleted}
                                      onMarkComplete={() => handleMarkComplete(blockId)}
                                      darkMode={true}
                                    />
                                  )}
                                  {isReflectionBlock(currentBlock) && (
                                    <ReflectionBlockCard
                                      block={currentBlock}
                                      isCompleted={isCompleted}
                                      onMarkComplete={() => handleMarkComplete(blockId)}
                                      darkMode={true}
                                    />
                                  )}
                                  {isDebriefBlock(currentBlock) && (
                                    <DebriefBlockCard
                                      block={currentBlock}
                                      isCompleted={isCompleted}
                                      onMarkComplete={() => handleMarkComplete(blockId)}
                                      darkMode={true}
                                    />
                                  )}
                                </motion.div>
                              </AnimatePresence>
                            </div>
                          </motion.div>
                        )}

                        {/* Enter Button for non-current, unlocked floors */}
                        {!isCurrent && !isLocked && (
                          <button
                            className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-white transition-all"
                            style={{
                              background: 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleFloorClick(index);
                            }}
                          >
                            {isDone ? 'Review' : 'Enter Room'}
                            <span>→</span>
                          </button>
                        )}
                      </motion.div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Progress Card */}
            <div 
              className="rounded-2xl p-6"
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                backdropFilter: 'blur(20px)',
                border: '1px solid rgba(139, 92, 246, 0.3)',
              }}
            >
              <h3 className="text-lg font-bold text-white mb-4">Mission Progress</h3>
              
              {/* Progress Bar */}
              <div className="mb-4">
                <div 
                  className="w-full h-2 rounded-full overflow-hidden"
                  style={{ background: 'rgba(255, 255, 255, 0.1)' }}
                >
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: 'linear-gradient(90deg, #8b5cf6, #a78bfa)' }}
                    initial={{ width: 0 }}
                    animate={{ width: `${(completedBlockIds.size / blocks.length) * 100}%` }}
                    transition={{ duration: 0.5 }}
                  />
                </div>
                <p className="text-sm text-purple-300 mt-2 text-right font-medium">
                  {completedBlockIds.size} / {blocks.length} completed
                </p>
              </div>

              {/* Checklist */}
              <div className="space-y-2">
                {blocks.map((block, index) => {
                  const bid = getBlockId(block);
                  const isDone = completedBlockIds.has(bid);
                  const blockMeta = STEP_TYPE_META[block.type] ?? { label: block.type };

                  return (
                    <div 
                      key={bid}
                      className="flex items-center gap-3 p-2 rounded-lg"
                      style={{
                        background: isDone ? 'rgba(16, 185, 129, 0.1)' : 'transparent',
                        borderBottom: '1px solid rgba(139, 92, 246, 0.2)',
                      }}
                    >
                      <div 
                        className="w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0"
                        style={{
                          background: isDone ? 'linear-gradient(135deg, #10b981, #059669)' : 'transparent',
                          border: `2px solid ${isDone ? '#10b981' : 'rgba(139, 92, 246, 0.5)'}`,
                        }}
                      >
                        {isDone && <span className="text-white text-xs font-bold">✓</span>}
                      </div>
                      <span className="text-sm text-white/80">{blockMeta.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tips Card */}
            <div 
              className="rounded-2xl p-6"
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                backdropFilter: 'blur(20px)',
                border: '1px solid rgba(139, 92, 246, 0.3)',
              }}
            >
              <h3 className="text-lg font-bold text-white mb-3">💡 Quick Tips</h3>
              <ul className="space-y-2 text-sm text-purple-200">
                <li className="flex items-start gap-2">
                  <span className="text-purple-400 mt-0.5">•</span>
                  <span>Click on any unlocked floor to explore</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-purple-400 mt-0.5">•</span>
                  <span>Complete each step to unlock the next</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-purple-400 mt-0.5">•</span>
                  <span>Watch the elevator move as you progress!</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}