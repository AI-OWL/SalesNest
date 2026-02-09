'use client';

import { useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  isReadBlock,
  isQuizBlock,
  isInteractiveCallBlock,
  isReflectionBlock,
  getBlockId,
  type Block,
} from '../../types';
import { ReadBlockCard } from './ReadBlockCard';
import { QuizBlockCard } from './QuizBlockCard';
import { InteractiveCallBlockCard } from './InteractiveCallBlockCard';
import { ReflectionBlockCard } from './ReflectionBlockCard';

export interface BlockRendererProps {
  blocks: Block[];
  /** Which block to show (one block at a time, room-style). */
  currentBlockIndex: number;
  completedBlockIds: Set<string>;
  onBlockComplete: (blockId: string) => void;
  courseId: string;
  moduleId: string;
  /** When true, block cards use light background and dark text for readability. */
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
    [onBlockComplete]
  );

  if (blocks.length === 0) return null;

  const safeIndex = Math.min(Math.max(0, currentBlockIndex), blocks.length - 1);
  const currentBlock = blocks[safeIndex];
  const blockId = getBlockId(currentBlock);
  const isCompleted = completedBlockIds.has(blockId);
  const stepLabel = `Step ${safeIndex + 1} of ${blocks.length}`;

  return (
    <div
      className={`rounded-2xl overflow-hidden ${
        darkMode
          ? 'border-0'
          : 'bg-card border border-border shadow-soft'
      }`}
      style={darkMode ? { backgroundColor: 'hsl(264, 28%, 26%)', backdropFilter: 'none' } : undefined}
    >
      {/* Room header: step indicator — solid in dark */}
      <div
        className={`flex items-center justify-between px-4 py-3 border-b ${
          darkMode ? 'border-violet-900' : 'border-border'
        }`}
        style={darkMode ? { backgroundColor: 'hsl(262, 24%, 20%)' } : undefined}
      >
        <span
          className={`text-sm font-semibold ${
            darkMode ? 'text-white' : 'text-muted-foreground'
          }`}
        >
          {stepLabel}
        </span>
        <span
          className={`text-xs ${darkMode ? 'text-violet-200/90' : 'text-muted-foreground'}`}
          aria-hidden
        >
          In this room
        </span>
      </div>

      {/* Single block — animate when changing */}
      <div className="p-4 md:p-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={blockId}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25 }}
          >
            {isReadBlock(currentBlock) && (
              <ReadBlockCard
                block={currentBlock}
                isCompleted={isCompleted}
                onMarkComplete={() => handleMarkComplete(blockId)}
                darkMode={darkMode}
              />
            )}
            {isQuizBlock(currentBlock) && (
              <QuizBlockCard
                block={currentBlock}
                isCompleted={isCompleted}
                onMarkComplete={() => handleMarkComplete(blockId)}
                darkMode={darkMode}
              />
            )}
            {isInteractiveCallBlock(currentBlock) && (
              <InteractiveCallBlockCard
                block={currentBlock}
                isCompleted={isCompleted}
                onMarkComplete={() => handleMarkComplete(blockId)}
                darkMode={darkMode}
              />
            )}
            {isReflectionBlock(currentBlock) && (
              <ReflectionBlockCard
                block={currentBlock}
                isCompleted={isCompleted}
                onMarkComplete={() => handleMarkComplete(blockId)}
                darkMode={darkMode}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
