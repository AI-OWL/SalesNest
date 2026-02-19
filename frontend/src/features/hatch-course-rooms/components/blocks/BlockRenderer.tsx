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
  reflection:            { label: 'Reflection',         icon: '' },
  module_intro:          { label: 'Module intro',        icon: '' },
  concept:               { label: 'Concept',             icon: '' },
  key_takeaway:          { label: 'Key takeaway',        icon: '' },
  checkpoint:            { label: 'Checkpoint',          icon: '' },
  quick_answer:          { label: 'Quick answer',        icon: '' },
  good_bad:              { label: 'Good vs bad',         icon: '' },
  roleplay:              { label: 'Roleplay',            icon: '' },
  flashcard:             { label: 'Flashcards',          icon: '' },
  red_flag_detector:     { label: 'Red flag detector',   icon: '' },
  drag_drop_features:    { label: 'Key features',        icon: '' },
  icp_profile_highlight: { label: 'Profile highlight',   icon: '' },
  signal_match:          { label: 'Pattern recognition', icon: '' },
  phrase_picker:         { label: 'Phrase picker',       icon: '' },
};

/** Blocks that render full-bleed centered (e.g. hero); others use max-w-5xl */
function isImmersiveBlock(block: Block): boolean {
  return isModuleIntroBlock(block);
}

/* ─── Rail positioning constant (single source of truth) ─── */
const RAIL_LEFT = 'calc(50% - min(32rem, 50vw) - 5rem)';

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
  if (isReflectionBlock(block))          return <ReflectionBlockCard    block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isModuleIntroBlock(block))         return <ModuleIntroCard         block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} stepIndex={stepIndex} totalSteps={totalSteps} />;
  if (isConceptBlock(block))             return <ConceptCard             block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isKeyTakeawayBlock(block))         return <KeyTakeawayCard         block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isCheckpointBlock(block))          return <CheckpointCard          block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isQuickAnswerBlock(block))         return <QuickAnswerCard         block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isGoodBadBlock(block))             return <GoodBadCard             block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isRoleplayBlock(block))            return <RoleplayCard            block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isFlashcardBlock(block))           return <FlashcardCard           block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isRedFlagDetectorBlock(block))     return <RedFlagDetectorCard     block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isDragDropFeaturesBlock(block))    return <DragDropFeaturesCard    block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isIcpProfileHighlightBlock(block)) return <IcpProfileHighlightCard block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isSignalMatchBlock(block))         return <SignalMatchCard         block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  if (isPhrasePickerBlock(block))        return <PhrasePickerCard        block={block} isCompleted={isCompleted} onMarkComplete={onMarkComplete} darkMode={darkMode} />;
  return null;
}

/* ═══════════════════════════════════════════
   MAIN BLOCK RENDERER
   ═══════════════════════════════════════════ */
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
  const [viewingIndex, setViewingIndex]   = useState(currentBlockIndex);
  const [railPulse, setRailPulse]         = useState(false);
  const blockScrollRef                    = useRef<HTMLDivElement>(null);
  const sectionRefs                       = useRef<(HTMLElement | null)[]>([]);
  const safeIndex = Math.min(Math.max(0, currentBlockIndex), Math.max(0, blocks.length - 1));

  /* ── hide nav while mounted ── */
  useEffect(() => {
    setHideNav(true);
    return () => setHideNav(false);
  }, [setHideNav]);

  /* ── keep viewingIndex ≥ currentBlockIndex ── */
  useEffect(() => {
    if (currentBlockIndex > viewingIndex) setViewingIndex(currentBlockIndex);
  }, [currentBlockIndex, viewingIndex]);

  /* ── scroll → viewingIndex tracker ── */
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
        if (dist < bestDist) { bestDist = dist; best = i; }
      });
      setViewingIndex((prev) => (best <= safeIndex ? best : prev));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener('scroll', onScroll);
  }, [darkMode, blocks.length, safeIndex]);

  /* ── mark complete + scroll to next ── */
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
      <div
        className={cn(
          'min-h-screen w-full flex flex-col',
          darkMode ? 'bg-background' : 'bg-white',
        )}
      >
        <main
          ref={blockScrollRef}
          className={cn(
            'relative flex-1 min-w-0 overflow-y-auto overflow-x-hidden flex flex-col',
            darkMode ? 'bg-transparent' : 'bg-white',
          )}
        >
          {/* ── Sticky top bar ── */}
          <div className="sticky top-0 z-20 flex items-center justify-between px-4 sm:px-6 py-4 pb-2 bg-gradient-to-b from-background/95 to-transparent">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className={cn(
                  'flex items-center gap-2 text-[13px] font-semibold',
                  'text-white/35 hover:text-white/70',
                  'transition-all rounded-lg px-3 py-2 -ml-1',
                  'hover:bg-white/[0.05]',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e8392d]/50',
                )}
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                Back to Map
              </button>
            ) : (
              <span />
            )}

            {/* Lesson counter pill */}
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3.5 py-1.5">
              <Target className="h-3.5 w-3.5 text-[#e8392d]" />
              <span className="text-[11px] font-bold text-white/50 tracking-wide">
                Lesson {viewingIndex + 1} of {blocks.length}
              </span>
            </div>
          </div>

          {/* ── Content + Rail ── */}
          <div className="relative flex-1 min-h-0">
            {darkMode && (
              <div
                className="absolute inset-0 pointer-events-none z-0 overflow-hidden"
                aria-hidden
              >
                {/* Fine dot grid — matches Your Journey */}
                <div
                  className="absolute inset-0 opacity-[0.06]"
                  style={{
                    backgroundImage: 'radial-gradient(circle at 1px 1px, hsl(var(--primary) / 0.5) 1px, transparent 0)',
                    backgroundSize: '28px 28px',
                  }}
                />

                {/* ════════════════════════════════════════
                    ELEVATOR RAIL — enhanced
                    ════════════════════════════════════════ */}
                <div
                  className="absolute top-0 bottom-0 flex justify-center"
                  style={{ left: RAIL_LEFT, width: '32px', transform: 'translateX(-50%)' }}
                  aria-hidden
                >
                  {/* Outer dark channel (recessed groove) */}
                  <div
                    className="absolute inset-0 rounded-sm"
                    style={{
                      background: 'linear-gradient(90deg, #0a0d18 0%, #090c16 50%, #0a0d18 100%)',
                      boxShadow: 'inset 0 0 8px rgba(0,0,0,0.6)',
                    }}
                  />

                  {/* Left metallic edge */}
                  <div
                    className="absolute left-0 top-0 bottom-0 w-[2px]"
                    style={{
                      background: 'linear-gradient(180deg, rgba(80,90,120,0.5) 0%, rgba(50,60,90,0.8) 40%, rgba(60,70,100,0.6) 100%)',
                      boxShadow: '1px 0 0 rgba(140,155,190,0.12)',
                    }}
                  />

                  {/* Right metallic edge */}
                  <div
                    className="absolute right-0 top-0 bottom-0 w-[2px]"
                    style={{
                      background: 'linear-gradient(180deg, rgba(40,48,70,0.9) 0%, rgba(55,65,95,0.7) 50%, rgba(40,48,70,0.9) 100%)',
                      boxShadow: '-1px 0 0 rgba(20,25,40,0.9)',
                    }}
                  />

                  {/* Base runner line — dim red */}
                  <div
                    className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2"
                    style={{
                      background: 'linear-gradient(180deg, transparent 0%, rgba(232,57,45,0.25) 8%, rgba(232,57,45,0.35) 50%, rgba(232,57,45,0.25) 92%, transparent 100%)',
                    }}
                  />
                </div>

                {/* Teal advance pulse — travels down rail when advancing */}
                {railPulse && (
                  <motion.div
                    className="absolute w-[3px] rounded-full -translate-x-1/2"
                    style={{
                      left: RAIL_LEFT,
                      background: 'linear-gradient(180deg, transparent, rgba(45,212,191,0.9), transparent)',
                      boxShadow: '0 0 12px 4px rgba(45,212,191,0.4)',
                      height: '25vh',
                    }}
                    initial={{ top: '10vh', opacity: 1 }}
                    animate={{ top: '80vh', opacity: 0 }}
                    transition={{ duration: 0.65, ease: 'easeOut' }}
                    aria-hidden
                  />
                )}
              </div>
            )}

            {/* ── Block sections ── */}
            {blocks.map((b, index) => {
              const blockId    = getBlockId(b);
              const isCompleted = completedBlockIds.has(blockId);
              const isLocked   = index > safeIndex;
              const isFocus    = index === viewingIndex;
              const isUpcoming = index === viewingIndex + 1;
              const isDone     = index < viewingIndex;
              const isImmersive = isImmersiveBlock(b);

              return (
                <section
                  key={blockId}
                  ref={(el) => { sectionRefs.current[index] = el; }}
                  className={cn(
                    'relative flex flex-col justify-center py-10 px-4 sm:px-6',
                    isImmersive ? 'min-h-0 py-8' : 'min-h-[85vh] py-12',
                  )}
                >
                  {/* ── PER-SECTION RAIL ELEMENTS ── */}
                  {darkMode && (
                    <>
                      {/* Active segment glow — brightens the runner only at focused block */}
                      {isFocus && (
                        <div
                          className="absolute top-0 bottom-0 w-px -translate-x-1/2 pointer-events-none z-[1]"
                          style={{
                            left: RAIL_LEFT,
                            background: 'linear-gradient(180deg, transparent 0%, rgba(232,57,45,0.9) 20%, rgba(232,57,45,1) 50%, rgba(232,57,45,0.9) 80%, transparent 100%)',
                            boxShadow: '0 0 8px 2px rgba(232,57,45,0.5), 0 0 20px 4px rgba(232,57,45,0.2)',
                          }}
                          aria-hidden
                        />
                      )}

                      {/* Floor stop node */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-[2] pointer-events-none"
                        style={{ left: RAIL_LEFT }}
                        aria-hidden
                      >
                        {isFocus ? (
                          /* Active node — teal pulsing ring */
                          <div className="relative flex items-center justify-center">
                            {/* Outer pulse ring */}
                            <motion.div
                              className="absolute rounded-full border border-teal-400/30"
                              style={{ width: 28, height: 28 }}
                              animate={{ scale: [1, 1.6], opacity: [0.6, 0] }}
                              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                            />
                            {/* Mid ring */}
                            <div
                              className="absolute rounded-full"
                              style={{
                                width: 20, height: 20,
                                background: 'rgba(45,212,191,0.12)',
                                border: '1px solid rgba(45,212,191,0.35)',
                              }}
                            />
                            {/* Core dot */}
                            <div
                              className="relative rounded-full"
                              style={{
                                width: 12, height: 12,
                                background: '#2dd4bf',
                                boxShadow: '0 0 0 2px rgba(45,212,191,0.25), 0 0 14px rgba(45,212,191,0.7)',
                              }}
                            />
                          </div>
                        ) : isDone ? (
                          /* Completed node — small solid teal */
                          <div
                            className="rounded-full"
                            style={{
                              width: 10, height: 10,
                              background: 'rgba(45,212,191,0.8)',
                              boxShadow: '0 0 6px rgba(45,212,191,0.4)',
                              border: '1.5px solid rgba(45,212,191,0.9)',
                            }}
                          />
                        ) : (
                          /* Locked node — dim muted */
                          <div
                            className="rounded-full"
                            style={{
                              width: 10, height: 10,
                              background: 'rgba(255,255,255,0.08)',
                              border: '1.5px solid rgba(255,255,255,0.12)',
                            }}
                          />
                        )}
                      </div>

                      {/* Horizontal connector: node → card left edge (focus only) */}
                      {isFocus && (
                        <div
                          className="absolute top-1/2 h-px -translate-y-1/2 pointer-events-none z-[1]"
                          style={{
                            left: `calc(${RAIL_LEFT} + 16px)`,
                            width: 'calc(5rem - 16px)',
                            background: 'linear-gradient(90deg, rgba(45,212,191,0.8), rgba(232,57,45,0.5))',
                            boxShadow: '0 0 6px rgba(45,212,191,0.35)',
                          }}
                          aria-hidden
                        />
                      )}
                    </>
                  )}

                  {/* ── Block card ── */}
                  <motion.div
                    className={cn(
                      'relative z-10 mx-auto w-full max-w-5xl',
                    )}
                    initial={false}
                    animate={{
                      opacity : isLocked   ? 0.45 : isFocus    ? 1    : isUpcoming ? 0.5 : 1,
                      scale   : isFocus    ? 1    : isUpcoming ? 0.96 : 1,
                    }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                  >
                    <div
                      className={cn(
                        'transition-all duration-300 rounded-2xl',
                        /* Focus ring — matches card red border theme */
                        isFocus && darkMode  && 'ring-1 ring-[#e8392d]/40 shadow-[0_0_40px_rgba(232,57,45,0.08)]',
                        isFocus && !darkMode && 'ring-2 ring-primary/50 shadow-[inset_0_0_24px_hsl(var(--primary)/0.1)]',
                      )}
                    >
                      {isLocked ? (
                        /* ── Locked state ── */
                        <div className="flex flex-col items-center justify-center min-h-[40vh] px-6 text-center rounded-2xl border border-white/[0.07] bg-white/[0.02]">
                          <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-5">
                            <span className="text-2xl">🔒</span>
                          </div>
                          <h3 className="text-[15px] font-bold text-white/60 mb-2">Lesson locked</h3>
                          <p className="text-[13px] text-white/30 max-w-xs mb-6 leading-relaxed">
                            Complete the previous lesson to unlock this one.
                          </p>
                          <button
                            type="button"
                            onClick={() => setViewingIndex(index - 1)}
                            className={cn(
                              'inline-flex items-center gap-2 px-5 py-2.5 rounded-full',
                              'border-2 border-[#e8392d]/50 text-[#e8392d] text-[13px] font-bold',
                              'transition-all hover:border-[#e8392d] hover:bg-[#e8392d]/[0.08]',
                              'hover:shadow-[0_0_0_3px_rgba(232,57,45,0.1)]',
                            )}
                          >
                            <ChevronLeft className="h-4 w-4" />
                            Previous lesson
                          </button>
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