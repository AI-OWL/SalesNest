'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ChevronLeft, Target, MoveVertical } from 'lucide-react';
import { useHatchLearnTheme } from '@/app/hatch/learn/HatchLearnThemeContext';
import { cn } from '@/lib/utils';
import {
  isReflectionBlock,
  isModuleIntroBlock,
  isConceptBlock,
  isKeyTakeawayBlock,
  isCheckpointBlock,
  isQuickAnswerBlock,
  isGoodBadBlock,
  isRoleplayBlock,
  isFlashcardBlock,
  isRedFlagDetectorBlock,
  isDragDropFeaturesBlock,
  isIcpProfileHighlightBlock,
  isSignalMatchBlock,
  isPhrasePickerBlock,
  getBlockId,
  type Block,
} from '../../types';
import { ReflectionBlockCard } from './ReflectionBlockCard';
import { ModuleIntroCard } from './ModuleIntroCard';
import { ConceptCard } from './ConceptCard';
import { KeyTakeawayCard } from './KeyTakeawayCard';
import { CheckpointCard } from './CheckpointCard';
import { QuickAnswerCard } from './QuickAnswerCard';
import { GoodBadCard } from './GoodBadCard';
import { RoleplayCard } from './RoleplayCard';
import { FlashcardCard } from './FlashcardCard';
import { RedFlagDetectorCard } from './RedFlagDetectorCard';
import { DragDropFeaturesCard } from './DragDropFeaturesCard';
import { IcpProfileHighlightCard } from './IcpProfileHighlightCard';
import { SignalMatchCard } from './SignalMatchCard';
import { PhrasePickerCard } from './PhrasePickerCard';

const STEP_TYPE_META: Record<string, { label: string; icon: string }> = {
  reflection: { label: 'Reflection', icon: '' },
  module_intro: { label: 'Module intro', icon: '' },
  concept: { label: 'Concept', icon: '' },
  key_takeaway: { label: 'Key takeaway', icon: '' },
  checkpoint: { label: 'Checkpoint', icon: '' },
  quick_answer: { label: 'Quick answer', icon: '' },
  good_bad: { label: 'Good vs bad', icon: '' },
  roleplay: { label: 'Roleplay', icon: '' },
  flashcard: { label: 'Flashcards', icon: '' },
  red_flag_detector: { label: 'Red flag detector', icon: '' },
  drag_drop_features: { label: 'Key features', icon: '' },
  icp_profile_highlight: { label: 'Profile highlight', icon: '' },
  signal_match: { label: 'Pattern recognition', icon: '' },
  phrase_picker: { label: 'Phrase picker', icon: '' },
};

/** Blocks that render full-bleed (own background); others get a centered reading column */
function isImmersiveBlock(block: Block): boolean {
  return isModuleIntroBlock(block) || isKeyTakeawayBlock(block);
}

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
  stepIndex,
  totalSteps,
}: {
  block: Block;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode: boolean;
  stepIndex?: number;
  totalSteps?: number;
}) {
  if (isReflectionBlock(block)) return <ReflectionBlockCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isModuleIntroBlock(block)) return <ModuleIntroCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} stepIndex={stepIndex} totalSteps={totalSteps} />;
  if (isConceptBlock(block)) return <ConceptCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isKeyTakeawayBlock(block)) return <KeyTakeawayCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isCheckpointBlock(block)) return <CheckpointCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isQuickAnswerBlock(block)) return <QuickAnswerCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isGoodBadBlock(block)) return <GoodBadCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isRoleplayBlock(block)) return <RoleplayCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isFlashcardBlock(block)) return <FlashcardCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isRedFlagDetectorBlock(block)) return <RedFlagDetectorCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isDragDropFeaturesBlock(block)) return <DragDropFeaturesCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isIcpProfileHighlightBlock(block)) return <IcpProfileHighlightCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isSignalMatchBlock(block)) return <SignalMatchCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isPhrasePickerBlock(block)) return <PhrasePickerCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  return null;
}

/* ═══════════════════════════════════════════
   MAIN BLOCK RENDERER — Overview + Continuous learning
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
  const { setHideNav } = useHatchLearnTheme();
  const [viewingIndex, setViewingIndex] = useState(currentBlockIndex);
  const [pageDirection, setPageDirection] = useState(0);
  const blockScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHideNav(true);
    return () => setHideNav(false);
  }, [setHideNav]);

  useEffect(() => {
    if (currentBlockIndex > viewingIndex) {
      setPageDirection(1);
      setViewingIndex(currentBlockIndex);
    }
  }, [currentBlockIndex, viewingIndex]);

  useEffect(() => {
    if (blockScrollRef.current) {
      blockScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [viewingIndex]);

  const handleMarkComplete = useCallback(
    (blockId: string) => {
      onBlockComplete(blockId);
      const idx = blocks.findIndex((b) => getBlockId(b) === blockId);
      if (idx >= 0 && idx < blocks.length - 1) {
        setPageDirection(1);
        setViewingIndex(idx + 1);
      }
    },
    [onBlockComplete, blocks],
  );

  const selectBlock = useCallback((index: number) => {
    setPageDirection(index >= viewingIndex ? 1 : -1);
    setViewingIndex(index);
  }, [viewingIndex]);

  if (blocks.length === 0) return null;

  const safeIndex = Math.min(Math.max(0, currentBlockIndex), blocks.length - 1);
  const block = blocks[viewingIndex];
  const bid = getBlockId(block);
  const isDone = completedBlockIds.has(bid);
  const isLocked = viewingIndex > safeIndex;
  const immersive = isImmersiveBlock(block);
  const progressPct = blocks.length > 0 ? Math.round((completedBlockIds.size / blocks.length) * 100) : 0;

  return (
    <div className={`w-full min-w-0 ${darkMode ? 'dark' : ''}`}>
      <div className={cn(
          'min-h-screen w-full flex flex-col lg:flex-row lg:h-screen lg:overflow-hidden',
          darkMode ? 'bg-gradient-to-b from-background to-muted/20' : 'bg-white'
        )}>
        {/* Left sidebar: progress + lesson list */}
        <aside className={cn(
          'w-full lg:w-[280px] lg:shrink-0 lg:border-r border-border/60 flex flex-col lg:h-screen lg:min-h-0 lg:overflow-hidden',
          darkMode ? 'bg-card/50' : 'bg-muted/30'
        )}>
          <div className="p-4 border-b border-border/60">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground mb-6 transition-all hover:bg-muted/50 rounded-xl px-3 py-2 -ml-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                Back to Map
              </button>
            )}
            <h2 className="text-lg font-bold text-foreground mb-1">Your Progress</h2>
            <p className="text-2xl font-black text-primary mb-2">{progressPct}%</p>
            <div className="h-2 w-full rounded-full bg-muted/50 overflow-hidden">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-primary to-primary/80"
                initial={{ width: 0 }}
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {completedBlockIds.size} of {blocks.length} lessons completed
            </p>
          </div>
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-4 pt-3 pb-2 border-b border-primary/20 shrink-0">
              <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                Module rooms
              </h3>
            </div>
            <div className="flex-1 min-h-0 flex">
              <ul className="flex-1 overflow-y-auto p-3 space-y-2 min-w-0">
                {blocks.map((b, index) => {
                  const blockId = getBlockId(b);
                  const done = completedBlockIds.has(blockId);
                  const locked = index > safeIndex;
                  const active = index === viewingIndex;
                  const meta = STEP_TYPE_META[b.type] ?? { label: b.type, icon: '' };
                  return (
                    <li key={blockId}>
                      <button
                        type="button"
                        onClick={() => !locked && selectBlock(index)}
                        disabled={locked}
                        className={cn(
                          'w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all border',
                          locked && 'opacity-60 cursor-not-allowed lesson-card-upcoming',
                          !locked && done && !active && 'lesson-card-completed',
                          !locked && !done && !active && 'lesson-card-upcoming',
                          active && 'lesson-card-current py-3'
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold',
                            done && !active && 'lesson-icon-completed',
                            active && 'lesson-icon-current',
                            !done && !active && 'lesson-icon-upcoming'
                          )}
                        >
                          {done ? '✓' : index + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className={cn(
                            'text-[10px] font-bold uppercase tracking-wider',
                            done && !active && 'lesson-label-completed',
                            active && 'lesson-label-current',
                            !done && !active && 'text-muted-foreground'
                          )}>
                            {meta.label}
                          </div>
                          <p className={cn(
                            'text-sm font-medium truncate',
                            active ? 'lesson-title-current' : 'text-foreground'
                          )}>
                            {b.title || meta.label}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            {/* Elevator: gradient track + car for quick jump */}
            {blocks.length > 0 && (
              <div
                className="w-12 shrink-0 flex flex-col py-2 pr-2"
                role="navigation"
                aria-label="Jump to lesson"
              >
                <div className="relative flex-1 min-h-[120px] rounded-xl elevator-track overflow-hidden shadow-inner">
                  {blocks.map((_, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => index <= safeIndex && selectBlock(index)}
                      disabled={index > safeIndex}
                      className="absolute left-0 right-0 h-full w-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                      style={{
                        top: `${(100 * index) / blocks.length}%`,
                        height: `${100 / blocks.length}%`,
                      }}
                      aria-label={`Lesson ${index + 1}`}
                    />
                  ))}
                  <motion.div
                    className="absolute left-1 right-1 min-h-9 rounded-lg elevator-car shadow-lg flex flex-col items-center justify-center py-1.5 pointer-events-none"
                    style={{
                      height: `${100 / blocks.length}%`,
                      top: `${(100 * viewingIndex) / blocks.length}%`,
                    }}
                    initial={false}
                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                  >
                    <MoveVertical className="w-3.5 h-3.5 opacity-90 shrink-0" />
                    <span className="text-sm font-bold leading-none mt-0.5">
                      {viewingIndex + 1}
                    </span>
                  </motion.div>
                </div>
              </div>
            )}
            </div>
          </div>
        </aside>

        {/* Right: selected block content — gradient + subtle pattern (sales: focus, growth) */}
        <main
          ref={blockScrollRef}
          className={cn(
            'relative flex-1 min-w-0 overflow-y-auto overflow-x-hidden flex flex-col',
            darkMode ? 'bg-transparent' : 'bg-white'
          )}
        >
          {false && !darkMode && (
            <div className="absolute inset-0 pointer-events-none z-0" aria-hidden>
              {/* Soft gradient: clarity at top, gentle primary accent (spotlight) */}
              <div className="absolute inset-0 bg-gradient-to-b from-white via-primary/[0.03] to-primary/[0.06]" />
              {/* Radial glow — “focus” / spotlight */}
              <div
                className="absolute inset-0 opacity-40"
                style={{
                  background: 'radial-gradient(ellipse 80% 50% at 50% 20%, hsl(var(--primary) / 0.08) 0%, transparent 60%)',
                }}
              />
              {/* Subtle grid — structure / pipeline */}
              <svg className="absolute inset-0 h-full w-full text-primary/[0.04]" preserveAspectRatio="xMidYMid slice">
                <defs>
                  <pattern id="sales-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                    <path d="M 32 0 L 0 0 0 32" fill="none" stroke="currentColor" strokeWidth="0.5" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#sales-grid)" />
              </svg>
            </div>
          )}
          <div className="flex items-center justify-end px-4 sm:px-6 pt-4 pb-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-muted/50 px-3 py-1.5 text-xs font-semibold text-muted-foreground">
              <Target className="h-3.5 w-3.5 text-primary" />
              Lesson {viewingIndex + 1} of {blocks.length}
            </span>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={viewingIndex}
              className="relative flex-1 flex flex-col min-h-0"
              initial={false}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.12 }}
            >
              {isLocked ? (
                <div className="flex flex-col items-center justify-center flex-1 min-h-[50vh] px-6 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-muted/50 flex items-center justify-center mb-4">
                    <span className="text-3xl">🔒</span>
                  </div>
                  <h3 className="text-lg font-bold mb-2">Lesson locked</h3>
                  <p className="text-muted-foreground text-sm max-w-xs mb-4">
                    Complete the previous lesson to unlock this one.
                  </p>
                  <button
                    type="button"
                    onClick={() => selectBlock(viewingIndex - 1)}
                    className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:bg-primary/90"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous lesson
                  </button>
                </div>
              ) : immersive ? (
                <div className="pt-2 pb-12 px-4 flex-1 flex flex-col justify-center items-center">
                  <RenderBlockCard
                    block={block}
                    isCompleted={isDone}
                    onMarkComplete={() => handleMarkComplete(bid)}
                    darkMode={darkMode}
                    stepIndex={viewingIndex}
                    totalSteps={blocks.length}
                  />
                </div>
              ) : (
                <div className="pt-2 pb-12 px-4 sm:px-6 flex-1">
                  <div className="max-w-4xl mx-auto">
                    <RenderBlockCard
                      block={block}
                      isCompleted={isDone}
                      onMarkComplete={() => handleMarkComplete(bid)}
                      darkMode={darkMode}
                      stepIndex={viewingIndex}
                      totalSteps={blocks.length}
                    />
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}