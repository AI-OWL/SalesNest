'use client';

import { useRef, useCallback } from 'react';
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
  completedBlockIds: Set<string>;
  onBlockComplete: (blockId: string) => void;
  courseId: string;
  moduleId: string;
}

export function BlockRenderer({
  blocks,
  completedBlockIds,
  onBlockComplete,
}: BlockRendererProps) {
  const blockRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const setRef = useCallback((blockId: string) => (el: HTMLDivElement | null) => {
    if (el) blockRefs.current.set(blockId, el);
  }, []);

  const scrollToNextBlock = useCallback(
    (justCompletedBlockId: string) => {
      const idx = blocks.findIndex((b) => getBlockId(b) === justCompletedBlockId);
      if (idx < 0 || idx >= blocks.length - 1) return;
      const nextBlock = blocks[idx + 1];
      const id = getBlockId(nextBlock);
      const el = blockRefs.current.get(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [blocks]
  );

  const handleMarkComplete = useCallback(
    (blockId: string) => {
      onBlockComplete(blockId);
      scrollToNextBlock(blockId);
    },
    [onBlockComplete, scrollToNextBlock]
  );

  return (
    <div className="space-y-6">
      {blocks.map((block) => {
        const blockId = getBlockId(block);
        const isCompleted = completedBlockIds.has(blockId);

        return (
          <div key={blockId} ref={setRef(blockId)}>
            {isReadBlock(block) && (
              <ReadBlockCard
                block={block}
                isCompleted={isCompleted}
                onMarkComplete={() => handleMarkComplete(blockId)}
              />
            )}
            {isQuizBlock(block) && (
              <QuizBlockCard
                block={block}
                isCompleted={isCompleted}
                onMarkComplete={() => handleMarkComplete(blockId)}
              />
            )}
            {isInteractiveCallBlock(block) && (
              <InteractiveCallBlockCard
                block={block}
                isCompleted={isCompleted}
                onMarkComplete={() => handleMarkComplete(blockId)}
              />
            )}
            {isReflectionBlock(block) && (
              <ReflectionBlockCard
                block={block}
                isCompleted={isCompleted}
                onMarkComplete={() => handleMarkComplete(blockId)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
