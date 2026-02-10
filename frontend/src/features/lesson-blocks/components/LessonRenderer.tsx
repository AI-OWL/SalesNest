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
  type SectionKey,
} from '../types';
import { SectionSeparator } from './SectionSeparator';

const SECTION_LABELS: Record<SectionKey, string> = {
  learn: 'Learn',
  coach: 'Coach',
  quick_check: 'Quick check',
  practice_time: 'Practice time',
  reflect: 'Reflect',
};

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
            <SectionSeparator label={SECTION_LABELS[group.section]} className="mb-6" />

            <div className="space-y-6">
              {group.blocks.map(({ block, index }) => {
                const key = getBlockId(block, index);

                return (
                  <motion.div
                    key={key}
                    ref={setBlockRef(index)}
                    data-block-index={index}
                    variants={item}
                    className="rounded-xl border border-border bg-card p-6 text-foreground"
                  >
                    {isReadBlock(block) && (
                      <div className="prose prose-sm max-w-none">
                        {block.title && <h3 className="text-lg font-semibold">{block.title}</h3>}
                        {block.coachNote && <p className="text-muted-foreground text-sm italic">{block.coachNote}</p>}
                        <div className="mt-2 whitespace-pre-wrap">{block.body}</div>
                        {block.key_takeaways?.length ? (
                          <ul className="mt-4 list-disc pl-5 text-sm">
                            {block.key_takeaways.map((t, i) => <li key={i}>{t}</li>)}
                          </ul>
                        ) : null}
                      </div>
                    )}
                    {isQuizBlock(block) && (
                      <div>
                        {block.coachNote && <p className="text-muted-foreground text-sm italic mb-2">{block.coachNote}</p>}
                        <p className="font-medium">{block.question}</p>
                        <ul className="mt-2 space-y-1">
                          {block.choices.map((c, i) => <li key={i} className="text-sm">{c}</li>)}
                        </ul>
                        {block.explanation && <p className="mt-3 text-sm text-muted-foreground">{block.explanation}</p>}
                      </div>
                    )}
                    {isCallPracticeBlock(block) && (
                      <div>
                        {block.coachNote && <p className="text-muted-foreground text-sm italic mb-2">{block.coachNote}</p>}
                        {block.title && <h3 className="text-lg font-semibold">{block.title}</h3>}
                        <p className="mt-2 text-sm">{block.scenario}</p>
                        <p className="mt-2 text-sm font-medium">Objective: {block.objective}</p>
                        {onStartCallPractice && (
                          <button
                            type="button"
                            className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
                            onClick={() => onStartCallPractice(getBlockId(block, index))}
                          >
                            Start call practice
                          </button>
                        )}
                      </div>
                    )}
                    {isReflectionBlock(block) && (
                      <div>
                        {block.coachNote && <p className="text-muted-foreground text-sm italic mb-2">{block.coachNote}</p>}
                        {block.title && <h3 className="text-lg font-semibold">{block.title}</h3>}
                        <p className="mt-2 text-sm">{block.prompt}</p>
                        <textarea
                          className="mt-3 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                          placeholder={block.placeholder ?? 'Your reflection...'}
                          rows={4}
                          readOnly
                        />
                      </div>
                    )}
                    {!isReadBlock(block) &&
                      !isQuizBlock(block) &&
                      !isCallPracticeBlock(block) &&
                      !isReflectionBlock(block) && (
                        <p className="text-sm text-muted-foreground">
                          Unknown block type: {(block as { type?: string }).type ?? 'unknown'}
                        </p>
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
