'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ChevronLeft, Target } from 'lucide-react';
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
  const [railPulse, setRailPulse] = useState(false);
  const blockScrollRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const safeIndex = Math.min(Math.max(0, currentBlockIndex), Math.max(0, blocks.length - 1));

  useEffect(() => {
    setHideNav(true);
    return () => setHideNav(false);
  }, [setHideNav]);

  useEffect(() => {
    if (currentBlockIndex > viewingIndex) setViewingIndex(currentBlockIndex);
  }, [currentBlockIndex, viewingIndex]);

  useEffect(() => {
    const el = blockScrollRef.current;
    if (!el || !darkMode) return;
    const onScroll = () => {
      const { scrollTop, clientHeight } = el;
      const viewCenter = scrollTop + clientHeight / 2;
      let best = 0;
      let bestDist = Infinity;
      sectionRefs.current.forEach((section, i) => {
        if (!section) return;
        const sectionCenter = section.offsetTop + section.offsetHeight / 2;
        const dist = Math.abs(sectionCenter - viewCenter);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      });
      setViewingIndex((prev) => (best <= safeIndex ? best : prev));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener('scroll', onScroll);
  }, [darkMode, blocks.length, safeIndex]);

  const handleMarkComplete = useCallback(
    (blockId: string) => {
      const idx = blocks.findIndex((b) => getBlockId(b) === blockId);
      onBlockComplete(blockId);
      if (idx >= 0 && idx < blocks.length - 1) {
        setRailPulse(true);
        setViewingIndex(idx + 1);
        setTimeout(() => {
          sectionRefs.current[idx + 1]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 80);
        setTimeout(() => setRailPulse(false), 800);
      }
    },
    [onBlockComplete, blocks],
  );

  if (blocks.length === 0) return null;

  return (
    <div className={`w-full min-w-0 ${darkMode ? 'dark' : ''}`}>
      <div className={cn(
          'min-h-screen w-full flex flex-col',
          darkMode ? 'bg-gradient-to-b from-background to-muted/20' : 'bg-white'
        )}>
        {/* Continuous vertical scroll: elevator rail + progressive disclosure */}
        <main
          ref={blockScrollRef}
          className={cn(
            'relative flex-1 min-w-0 overflow-y-auto overflow-x-hidden flex flex-col',
            darkMode ? 'bg-transparent' : 'bg-white'
          )}
        >
          {/* Sticky top bar */}
          <div className="sticky top-0 z-20 flex items-center justify-between px-4 sm:px-6 py-4 pb-2 bg-gradient-to-b from-background/95 to-transparent dark:from-background/90">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-all hover:bg-muted/50 rounded-xl px-3 py-2 -ml-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                Back to Map
              </button>
            ) : (
              <span />
            )}
            <span className="inline-flex items-center gap-2 rounded-full bg-muted/50 px-3 py-1.5 text-xs font-semibold text-muted-foreground">
              <Target className="h-3.5 w-3.5 text-primary" />
              Lesson {viewingIndex + 1} of {blocks.length}
            </span>
          </div>

          {/* Content wrapper: full height for rail; sections for each block */}
          <div className="relative flex-1 min-h-0">
            {darkMode && (
              <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden>
                {/* Very faint grid for map continuity */}
                <div
                  className="absolute inset-0 opacity-[0.04]"
                  style={{
                    backgroundImage: 'linear-gradient(hsl(210 40% 60%) 1px, transparent 1px), linear-gradient(90deg, hsl(210 40% 60%) 1px, transparent 1px)',
                    backgroundSize: '24px 24px',
                  }}
                />
                {/* Elevator rail: track with metallic edges + recessed channel + runner line */}
                <div
                  className="absolute top-0 bottom-0 w-8 -translate-x-1/2 flex justify-center"
                  style={{ left: 'calc(50% - min(32rem, 50vw) - 5rem)' }}
                  aria-hidden
                >
                  {/* Left edge of rail (metallic highlight) */}
                  <div
                    className="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-full"
                    style={{
                      background: 'linear-gradient(180deg, hsl(215 15% 35% / 0.9) 0%, hsl(215 12% 22% / 0.95) 50%, hsl(215 15% 28% / 0.9) 100%)',
                      boxShadow: '1px 0 0 hsl(215 20% 45% / 0.6)',
                    }}
                  />
                  {/* Right edge of rail (metallic highlight) */}
                  <div
                    className="absolute right-0 top-0 bottom-0 w-[3px] rounded-r-full"
                    style={{
                      background: 'linear-gradient(180deg, hsl(215 12% 22% / 0.95) 0%, hsl(215 15% 28% / 0.9) 50%, hsl(215 15% 35% / 0.9) 100%)',
                      boxShadow: '-1px 0 0 hsl(215 10% 18% / 0.8)',
                    }}
                  />
                  {/* Recessed channel (groove where runner travels) */}
                  <div
                    className="absolute left-[3px] right-[3px] top-0 bottom-0 rounded-none"
                    style={{
                      background: 'linear-gradient(90deg, hsl(215 18% 12% / 0.95) 0%, hsl(215 15% 10% / 0.98) 50%, hsl(215 18% 12% / 0.95) 100%)',
                      boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.4), inset 0 -1px 0 hsl(215 20% 18% / 0.5)',
                    }}
                  />
                  {/* Muted red runner line (bright glow only at active block via per-section overlay) */}
                  <div className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-primary/50" />
                </div>
                {/* Teal pulse when advancing to next block */}
                {railPulse && (
                  <motion.div
                    className="absolute top-0 w-2 h-[30vh] rounded-full bg-teal-400/40 -translate-x-1/2"
                    style={{
                      left: 'calc(50% - min(32rem, 50vw) - 5rem)',
                      boxShadow: '0 0 24px 8px hsl(173 80% 40% / 0.35)',
                    }}
                    initial={{ top: 0, opacity: 1 }}
                    animate={{ top: '70vh', opacity: 0 }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                    aria-hidden
                  />
                )}
              </div>
            )}

            {blocks.map((b, index) => {
              const blockId = getBlockId(b);
              const isCompleted = completedBlockIds.has(blockId);
              const isLocked = index > safeIndex;
              const isFocus = index === viewingIndex;
              const isUpcoming = index === viewingIndex + 1;
              const isImmersive = isImmersiveBlock(b);
              return (
                <section
                  key={blockId}
                  ref={(el) => { sectionRefs.current[index] = el; }}
                  className="relative min-h-[85vh] flex flex-col justify-center py-12 px-4 sm:px-6"
                >
                  {/* Red glow segment on rail only at this block when focused */}
                  {darkMode && isFocus && (
                    <div
                      className="absolute top-0 bottom-0 w-8 -translate-x-1/2 flex justify-center z-0 pointer-events-none"
                      style={{ left: 'calc(50% - min(32rem, 50vw) - 5rem)' }}
                      aria-hidden
                    >
                      <div
                        className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-primary"
                        style={{
                          boxShadow: '0 0 10px 1px hsl(var(--primary) / 0.7), 0 0 20px 2px hsl(var(--primary) / 0.4)',
                        }}
                      />
                    </div>
                  )}
                  {/* Elevator floor dots: Teal (done) / Red (active) */}
                  {darkMode && (
                    <div
                      className={cn(
                        'absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-0 rounded-full',
                        isFocus
                          ? 'w-4 h-4 bg-primary border-2 border-primary shadow-[0_0_12px_3px_hsl(var(--primary)/0.5)] animate-pulse'
                          : index < viewingIndex
                            ? 'w-3 h-3 bg-teal-400 border-2 border-teal-400/90'
                            : 'w-3 h-3 bg-muted border-2 border-muted-foreground/30'
                      )}
                      style={{ left: 'calc(50% - min(32rem, 50vw) - 5rem)' }}
                      aria-hidden
                    />
                  )}
                  {/* Horizontal connector: rail right edge to card left edge */}
                  {darkMode && isFocus && (
                    <div
                      className="absolute top-1/2 h-0.5 -translate-y-1/2 z-0 bg-primary"
                      style={{
                        left: 'calc(50% - min(32rem, 50vw) - 5rem + 16px)',
                        width: 'calc(5rem - 16px)',
                        boxShadow: '0 0 8px 1px hsl(var(--primary) / 0.6)',
                      }}
                      aria-hidden
                    />
                  )}
                  {/* Block card: focus = full + glow; upcoming = dimmed + smaller */}
                  <motion.div
                    className={cn(
                      'relative z-10 mx-auto w-full',
                      isImmersive ? 'flex justify-center' : 'max-w-5xl'
                    )}
                    initial={false}
                    animate={{
                      opacity: isLocked ? 0.5 : isFocus ? 1 : isUpcoming ? 0.5 : 1,
                      scale: isFocus ? 1 : isUpcoming ? 0.96 : 1,
                    }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                  >
                    <div
                      className={cn(
                        'transition-all duration-300 rounded-2xl py-1',
                        isFocus && darkMode && 'ring-2 ring-teal-400/70 shadow-[0_0_32px_rgba(255,77,77,0.25),0_0_48px_hsl(173_80%_50%_/_0.2),0_0_0_1px_hsl(173_80%_50%_/_0.3)]',
                        isFocus && !darkMode && 'ring-2 ring-teal-400/50 shadow-[0_0_32px_rgba(255,77,77,0.2),0_0_24px_hsl(173_80%_40%_/_0.15)]'
                      )}
                    >
                      {isLocked ? (
                        <div className="flex flex-col items-center justify-center min-h-[40vh] px-6 text-center rounded-2xl border border-border bg-muted/30">
                          <div className="w-16 h-16 rounded-2xl bg-muted/50 flex items-center justify-center mb-4">
                            <span className="text-3xl">🔒</span>
                          </div>
                          <h3 className="text-lg font-bold mb-2">Lesson locked</h3>
                          <p className="text-muted-foreground text-sm max-w-xs mb-4">
                            Complete the previous lesson to unlock this one.
                          </p>
                          <button
                            type="button"
                            onClick={() => setViewingIndex(index - 1)}
                            className="flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm hover:bg-primary/90"
                          >
                            <ChevronLeft className="h-4 w-4" />
                            Previous lesson
                          </button>
                        </div>
                      ) : isImmersive ? (
                        <div className="flex justify-center">
                          <RenderBlockCard
                            block={b}
                            isCompleted={isCompleted}
                            onMarkComplete={() => handleMarkComplete(blockId)}
                            darkMode={darkMode}
                            stepIndex={index}
                            totalSteps={blocks.length}
                          />
                        </div>
                      ) : (
                        <RenderBlockCard
                          block={b}
                          isCompleted={isCompleted}
                          onMarkComplete={() => handleMarkComplete(blockId)}
                          darkMode={darkMode}
                          stepIndex={index}
                          totalSteps={blocks.length}
                        />
                      )}
                    </div>
                  </motion.div>
                </section>
              );
            })}
          </div>
        </main>
      </div>
    </div>
  );
}