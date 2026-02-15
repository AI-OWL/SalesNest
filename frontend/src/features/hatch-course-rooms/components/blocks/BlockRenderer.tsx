'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { useHatchLearnTheme } from '@/app/hatch/learn/HatchLearnThemeContext';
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
  const [view, setView] = useState<'overview' | 'block'>('overview');
  const [viewingIndex, setViewingIndex] = useState(currentBlockIndex);
  const [pageDirection, setPageDirection] = useState(0);
  const [leftDoorSwing, setLeftDoorSwing] = useState(false);
  const [rightDoorSwing, setRightDoorSwing] = useState(false);
  const blockScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHideNav(view === 'block');
    return () => setHideNav(false);
  }, [view, setHideNav]);

  useEffect(() => {
    if (view === 'block' && blockScrollRef.current) {
      blockScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [viewingIndex, view]);

  // Sync viewing index with progress only when on overview (e.g. after completing a block elsewhere).
  // When user clicks "Review" we set view to 'block' and viewingIndex to their choice — don't overwrite.
  useEffect(() => {
    if (view === 'overview' && currentBlockIndex > viewingIndex) {
      setPageDirection(1);
      setViewingIndex(currentBlockIndex);
    }
  }, [view, currentBlockIndex, viewingIndex]);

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

  const goToNextBlock = useCallback(() => {
    setPageDirection(1);
    setViewingIndex((i) => Math.min(blocks.length - 1, i + 1));
    setRightDoorSwing(true);
    setTimeout(() => setRightDoorSwing(false), 520);
  }, [blocks.length]);

  const goToPrevBlock = useCallback(() => {
    setPageDirection(-1);
    setViewingIndex((i) => Math.max(0, i - 1));
    setLeftDoorSwing(true);
    setTimeout(() => setLeftDoorSwing(false), 520);
  }, []);

  const viewingIndexRef = useRef(viewingIndex);
  viewingIndexRef.current = viewingIndex;
  const goToBlockPage = useCallback((index: number) => {
    setPageDirection(index >= viewingIndexRef.current ? 1 : -1);
    setViewingIndex(index);
    setView('block');
  }, []);

  const backToOverview = useCallback(() => setView('overview'), []);

  if (blocks.length === 0) return null;

  const safeIndex = Math.min(Math.max(0, currentBlockIndex), blocks.length - 1);

  // ── Lesson view: room with left/right doors, content in center ──
  if (view === 'block') {
    const block = blocks[viewingIndex];
    const bid = getBlockId(block);
    const isDone = completedBlockIds.has(bid);
    const isLocked = viewingIndex > safeIndex;
    const immersive = isImmersiveBlock(block);
    const transition = { type: 'tween' as const, duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] as const };
    const slideVariants = {
      enterPrev: { opacity: 0, x: -80 },
      enterNext: { opacity: 0, x: 80 },
      center: { opacity: 1, x: 0 },
      exitPrev: { opacity: 0, x: 80 },
      exitNext: { opacity: 0, x: -80 },
    };

    return (
      <div className={`w-full min-w-0 ${darkMode ? 'dark' : ''}`}>
        <div className="min-h-screen w-full min-w-0 flex flex-col bg-background">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-4 px-4 sm:px-6 py-3 bg-background/90 backdrop-blur-md border-b border-border">
            <button
              type="button"
              onClick={backToOverview}
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground rounded-lg px-2 py-1.5 -ml-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Back to module</span>
            </button>
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {viewingIndex + 1} / {blocks.length}
            </span>
          </header>

          <div className="flex-1 flex min-h-0 w-full relative">
            {/* Left door */}
            <motion.div
              className="absolute left-0 top-0 bottom-0 z-20 w-14 sm:w-20 flex items-center justify-center origin-left"
              style={{ perspective: '400px' }}
              initial={false}
              animate={{ rotateY: leftDoorSwing ? [0, 78, 0] : 0 }}
              transition={{ duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
            >
              <button
                type="button"
                onClick={goToPrevBlock}
                disabled={viewingIndex === 0}
                className="w-full h-full flex flex-col items-center justify-center gap-1 border-r-2 border-border bg-card/95 hover:bg-muted/60 disabled:opacity-40 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset rounded-r-lg shadow-sm"
                aria-label="Previous lesson"
              >
                <ChevronLeft className="w-6 h-6 text-muted-foreground" />
                <span className="text-[10px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider">Prev</span>
              </button>
            </motion.div>

            <main
              ref={blockScrollRef}
              className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden flex flex-col mx-14 sm:mx-20 border-x border-border bg-gradient-to-b from-background to-muted/20"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={viewingIndex}
                  className="relative w-full flex flex-col min-h-full flex-1"
                  initial={pageDirection >= 0 ? slideVariants.enterNext : slideVariants.enterPrev}
                  animate={slideVariants.center}
                  exit={pageDirection >= 0 ? slideVariants.exitNext : slideVariants.exitPrev}
                  transition={transition}
                >
                {isLocked ? (
                  <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 text-center">
                    <p className="text-muted-foreground text-sm max-w-xs mb-1">
                      Complete the previous lesson to unlock this one
                    </p>
                    <p className="text-muted-foreground/80 text-xs mb-6">You’re making progress.</p>
                    <button
                      type="button"
                      onClick={goToPrevBlock}
                      className="text-sm font-medium text-primary hover:text-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg px-4 py-2"
                    >
                      ← Previous lesson
                    </button>
                  </div>
                ) : immersive ? (
                  <div className="pt-4 pb-24 flex-1 min-h-full flex flex-col justify-center items-center">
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
                  <div className="pt-8 pb-24 px-4 sm:px-6 flex-1 min-h-full">
                    <div className="max-w-2xl mx-auto">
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

                  <div className="fixed bottom-4 left-14 right-14 sm:left-20 sm:right-20 flex justify-center z-10 pointer-events-none">
                    <div className="pointer-events-auto flex items-center gap-1.5 px-3 py-2 rounded-full bg-background/90 backdrop-blur border border-border shadow-sm" role="tablist" aria-label="Lessons">
                      {blocks.map((_, i) => (
                        <button
                          key={i}
                          type="button"
                          role="tab"
                          aria-selected={i === viewingIndex}
                          aria-label={`Lesson ${i + 1}`}
                          onClick={() => {
                            if (i <= safeIndex) {
                              setPageDirection(i >= viewingIndex ? 1 : -1);
                              setViewingIndex(i);
                            }
                          }}
                          disabled={i > safeIndex}
                          className={`rounded-full transition-all duration-200 ${
                            i === viewingIndex
                              ? 'h-2 w-8 bg-primary'
                              : i < viewingIndex
                                ? 'h-1.5 w-1.5 bg-success'
                                : 'h-1.5 w-1.5 bg-muted-foreground/40'
                          } ${i <= safeIndex ? 'hover:opacity-80 cursor-pointer' : 'cursor-not-allowed'}`}
                        />
                      ))}
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </main>

            <motion.div
              className="absolute right-0 top-0 bottom-0 z-20 w-14 sm:w-20 flex items-center justify-center origin-right"
              style={{ perspective: '400px' }}
              initial={false}
              animate={{ rotateY: rightDoorSwing ? [0, -78, 0] : 0 }}
              transition={{ duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }}
            >
              <button
                type="button"
                onClick={goToNextBlock}
                disabled={viewingIndex === blocks.length - 1}
                className="w-full h-full flex flex-col items-center justify-center gap-1 border-l-2 border-border bg-card/95 hover:bg-muted/60 disabled:opacity-40 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset rounded-l-lg shadow-sm"
                aria-label="Next lesson"
              >
                <ChevronRight className="w-6 h-6 text-muted-foreground" />
                <span className="text-[10px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider">Next</span>
              </button>
            </motion.div>
          </div>
        </div>
      </div>
    );
  }

  // ── Overview: simple list of lessons, one column ──
  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen bg-background">
        <div className="max-w-xl mx-auto px-4 pt-8 pb-16">
          {onBack && (
            <button
              onClick={onBack}
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-8 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg px-2 py-1 -ml-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Map
            </button>
          )}

          <div className="mb-8">
            <div className="h-1 w-full rounded-full bg-muted mb-2">
              <motion.div
                className="h-full rounded-full bg-primary"
                initial={{ width: 0 }}
                animate={{ width: `${(completedBlockIds.size / blocks.length) * 100}%` }}
                transition={{ duration: 0.4 }}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {completedBlockIds.size} of {blocks.length} completed
            </p>
          </div>

          <ul className="space-y-2">
            {blocks.map((block, index) => {
              const bid = getBlockId(block);
              const isDone = completedBlockIds.has(bid);
              const isLocked = index > safeIndex;
              const blockMeta = STEP_TYPE_META[block.type] ?? { label: block.type, icon: '' };
              const canOpen = !isLocked;

              return (
                <li key={bid}>
                  <button
                    type="button"
                    onClick={() => canOpen && goToBlockPage(index)}
                    disabled={isLocked}
                    className={`w-full flex items-center gap-4 rounded-xl px-4 py-3.5 text-left transition-colors border ${
                      isLocked
                        ? 'border-border bg-muted/30 opacity-60 cursor-not-allowed'
                        : 'border-border bg-card hover:bg-muted/50 hover:border-border'
                    } focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold ${
                        isDone ? 'bg-success/15 text-success' : isLocked ? 'bg-muted text-muted-foreground' : 'bg-primary/15 text-primary'
                      }`}
                    >
                      {isDone ? '✓' : index + 1}
                    </span>
                    <span className="flex-1 min-w-0 text-sm font-medium text-foreground">
                      {block.title || blockMeta.label}
                    </span>
                    {canOpen && (
                      <span className="text-xs text-muted-foreground shrink-0">
                        {isDone ? 'Review' : 'Open'} →
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}