'use client';

import { useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  getBlockId,
  isReadBlock,
  isQuizBlock,
  isCallPracticeBlock,
  isReflectionBlock,
  type LessonBlock,
} from '../types';
import type { SectionKey } from './SectionHeader';
import { SectionHeader } from './SectionHeader';
import { ReadBlock } from './ReadBlock';
import { QuizBlock } from './QuizBlock';
import { CallPracticeBlock } from './CallPracticeBlock';
import { ReflectionBlock } from './ReflectionBlock';
import { UnknownBlockFallback } from './UnknownBlockFallback';

interface LessonRendererProps {
  blocks: LessonBlock[];
  className?: string;
  onStartCallPractice?: (blockId: string) => void | Promise<void>;
  /** Called when a block scrolls into view (for progress indicator). */
  onCurrentBlockChange?: (index: number) => void;
}

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

const item = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0 },
};

function getSectionForBlock(block: LessonBlock, index: number): SectionKey {
  if (isReadBlock(block)) return index === 0 ? 'learn' : 'coach';
  if (isQuizBlock(block)) return 'quick_check';
  if (isCallPracticeBlock(block)) return 'practice_time';
  if (isReflectionBlock(block)) return 'reflect';
  return 'learn';
}

/** Group consecutive blocks that share the same section. */
function groupBlocksBySection(
  blocks: LessonBlock[]
): Array<{ section: SectionKey; blocks: Array<{ block: LessonBlock; index: number }> }> {
  const groups: Array<{ section: SectionKey; blocks: Array<{ block: LessonBlock; index: number }> }> = [];
  let currentSection: SectionKey | null = null;

  blocks.forEach((block, index) => {
    const section = getSectionForBlock(block, index);
    if (section !== currentSection) {
      currentSection = section;
      groups.push({ section, blocks: [{ block, index }] });
    } else {
      groups[groups.length - 1].blocks.push({ block, index });
    }
  });

  return groups;
}

export function LessonRenderer({
  blocks,
  className,
  onStartCallPractice,
  onCurrentBlockChange,
}: LessonRendererProps) {
  const blockRefs = useRef<(HTMLDivElement | null)[]>([]);
  const observerRef = useRef<IntersectionObserver | null>(null);

  const setBlockRef = useCallback(
    (index: number) => (el: HTMLDivElement | null) => {
      blockRefs.current[index] = el;
    },
    []
  );

  useEffect(() => {
    if (!onCurrentBlockChange || blocks.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.blockIndex);
          if (!Number.isNaN(index)) onCurrentBlockChange(index);
        }
      },
      { rootMargin: '-15% 0px -55% 0px', threshold: 0 }
    );
    observerRef.current = observer;

    const timer = setTimeout(() => {
      const refs = blockRefs.current;
      for (let i = 0; i < blocks.length; i++) {
        const el = refs[i];
        if (el) observer.observe(el);
      }
    }, 100);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
      observerRef.current = null;
    };
  }, [blocks.length, onCurrentBlockChange]);

  const groups = groupBlocksBySection(blocks);

  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className={className}
    >
      <div className="mx-auto max-w-[800px]">
        {groups.map((group) => (
          <section
            key={`${group.section}-${group.blocks[0].index}`}
            className="mb-14 last:mb-0"
          >
            <SectionHeader section={group.section} className="mb-6" />

            <div className="space-y-6">
              {group.blocks.map(({ block, index }) => {
                const key = getBlockId(block, index);

                return (
                  <motion.div
                    key={key}
                    ref={setBlockRef(index)}
                    data-block-index={index}
                    variants={item}
                  >
                    {isReadBlock(block) && <ReadBlock block={block} />}
                    {isQuizBlock(block) && <QuizBlock block={block} />}
                    {isCallPracticeBlock(block) && (
                      <CallPracticeBlock
                        block={block}
                        onStartCallPractice={onStartCallPractice}
                      />
                    )}
                    {isReflectionBlock(block) && (
                      <ReflectionBlock block={block} />
                    )}
                    {!isReadBlock(block) &&
                      !isQuizBlock(block) &&
                      !isCallPracticeBlock(block) &&
                      !isReflectionBlock(block) && (
                        <UnknownBlockFallback
                          blockType={
                            typeof (block as { type?: string }).type === 'string'
                              ? (block as { type: string }).type
                              : 'unknown'
                          }
                          index={index}
                        />
                      )}
                  </motion.div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </motion.div>
  );
}
