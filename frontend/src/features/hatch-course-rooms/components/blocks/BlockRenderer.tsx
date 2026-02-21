"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ChevronLeft, Building2 } from "lucide-react";
import { useHatchLearnTheme } from "@/app/hatch/learn/HatchLearnThemeContext";
import { cn } from "@/lib/utils";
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
} from "../../types";
import { ReflectionBlockCard }       from "./ReflectionBlockCard";
import { ModuleIntroCard }            from "./ModuleIntroCard";
import { ConceptCard }                from "./ConceptCard";
import { KeyTakeawayCard }            from "./KeyTakeawayCard";
import { CheckpointCard }             from "./CheckpointCard";
import { QuickAnswerCard }            from "./QuickAnswerCard";
import { GoodBadCard }                from "./GoodBadCard";
import { RoleplayCard }               from "./RoleplayCard";
import { FlashcardCard }              from "./FlashcardCard";
import { RedFlagDetectorCard }        from "./RedFlagDetectorCard";
import { DragDropFeaturesCard }       from "./DragDropFeaturesCard";
import { IcpProfileHighlightCard }    from "./IcpProfileHighlightCard";
import { SignalMatchCard }            from "./SignalMatchCard";
import { PhrasePickerCard }           from "./PhrasePickerCard";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function isImmersiveBlock(block: Block): boolean {
  return isModuleIntroBlock(block);
}

function getBlockType(block: Block): string {
  if (isModuleIntroBlock(block))       return "Intro";
  if (isConceptBlock(block))           return "Concept";
  if (isKeyTakeawayBlock(block))       return "Key Takeaway";
  if (isCheckpointBlock(block))        return "Checkpoint";
  if (isQuickAnswerBlock(block))       return "Quick Answer";
  if (isGoodBadBlock(block))           return "Good vs Bad";
  if (isRoleplayBlock(block))          return "Roleplay";
  if (isFlashcardBlock(block))         return "Flashcard";
  if (isRedFlagDetectorBlock(block))   return "Red Flag";
  if (isDragDropFeaturesBlock(block))  return "Key Features";
  if (isIcpProfileHighlightBlock(block)) return "ICP Profile";
  if (isSignalMatchBlock(block))       return "Pattern";
  if (isPhrasePickerBlock(block))      return "Phrase Picker";
  if (isReflectionBlock(block))        return "Reflection";
  return "Lesson";
}

function LockedBlockPlaceholder({ onGoPrevious }: { onGoPrevious: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[40vh] px-6 text-center rounded-2xl border border-white/[0.07] bg-white/[0.02]">
      <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-5">
        <span className="text-2xl">🔒</span>
      </div>
      <h3 className="text-[15px] font-bold text-white mb-2">Lesson locked</h3>
      <p className="text-[13px] text-white/55 max-w-xs mb-6 leading-relaxed">
        Complete the previous lesson to unlock this one.
      </p>
      <button
        type="button"
        onClick={onGoPrevious}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-white text-[13px] font-bold hover:bg-primary/90 transition-all"
      >
        <ChevronLeft className="h-4 w-4" /> Previous lesson
      </button>
    </div>
  );
}

function RenderBlockCard({
  block, isCompleted, onMarkComplete, darkMode, stepIndex, totalSteps,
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

// ─────────────────────────────────────────────────────────────────────────────
// LessonRail
// ─────────────────────────────────────────────────────────────────────────────

function LessonRail({
  blocks, viewingIndex, safeIndex, darkMode, onBack, onSelect,
}: {
  blocks: Block[];
  viewingIndex: number;
  safeIndex: number;
  darkMode: boolean;
  onBack?: () => void;
  onSelect: (i: number) => void;
}) {
  const railBodyRef  = useRef<HTMLDivElement>(null);
  const activeDotRef = useRef<HTMLDivElement | null>(null);
  const firstDotRef  = useRef<HTMLDivElement | null>(null);
  const fillRef      = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const body      = railBodyRef.current;
    const fill      = fillRef.current;
    const activeDot = activeDotRef.current;
    const firstDot  = firstDotRef.current;
    if (!body || !fill) return;

    // At index 0, no fill needed — active dot IS the first dot
    if (viewingIndex === 0 || !activeDot || !firstDot) {
      fill.style.height = "0px";
      return;
    }

    const bodyRect   = body.getBoundingClientRect();
    const firstRect  = firstDot.getBoundingClientRect();
    const activeRect = activeDot.getBoundingClientRect();

    const startY = firstRect.top  + firstRect.height  / 2 - bodyRect.top;
    const endY   = activeRect.top + activeRect.height / 2 - bodyRect.top;

    fill.style.top    = `${startY}px`;
    fill.style.height = `${Math.max(0, endY - startY)}px`;
  }, [viewingIndex, blocks.length]);

  return (
    <aside className={cn(
      "w-44 shrink-0 flex flex-col h-full border-r",
      darkMode ? "bg-background border-white/[0.07]" : "bg-white border-border",
    )}>
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className={cn(
            "flex items-center gap-2 px-4 py-4 text-[13px] font-semibold transition-colors shrink-0 w-full text-left",
            darkMode ? "text-white/80 hover:text-white" : "text-foreground/80 hover:text-foreground",
          )}
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          Back to Map
        </button>
      )}

      <div ref={railBodyRef} className="flex-1 min-h-0 relative flex flex-col py-5">
        {/* Background rail */}
        <div aria-hidden className="absolute left-[21px] top-5 bottom-5 w-0.5 rounded-full pointer-events-none bg-primary/20" />
        {/* Filled rail */}
        <div ref={fillRef} aria-hidden className="absolute left-[21px] w-0.5 rounded-full pointer-events-none bg-primary" />

        <ul className="flex-1 flex flex-col justify-between min-h-0">
          {blocks.map((block, i) => {
            const isCurrent = i === viewingIndex;
            const isDone    = i < viewingIndex;
            const isLocked  = i > safeIndex;
            const label     = getBlockType(block);

            return (
              <li key={i} className="flex items-center gap-0">
                {/* Dot — always attach firstDotRef to index 0, activeDotRef to current */}
                <div className="w-[44px] flex justify-center shrink-0 relative z-10">
                  {isCurrent ? (
                    <div
                      ref={(el) => {
                        activeDotRef.current = el;
                        if (i === 0) firstDotRef.current = el;
                      }}
                      className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-[12px] font-bold text-primary-foreground shrink-0 bg-primary"
                    >
                      {i + 1}
                    </div>
                  ) : isDone ? (
                    <div
                      ref={i === 0 ? firstDotRef : undefined}
                      className="w-[8px] h-[8px] rounded-full shrink-0 bg-primary"
                    />
                  ) : (
                    <div
                      ref={i === 0 ? firstDotRef : undefined}
                      className={cn(
                        "w-[8px] h-[8px] rounded-full shrink-0 bg-primary/25",
                        isLocked && "opacity-40",
                      )}
                    />
                  )}
                </div>

                {/* Label — block type instead of "Lesson N" */}
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => !isLocked && onSelect(i)}
                  className={cn(
                    "flex-1 text-left pr-3 text-[12px] leading-none bg-transparent border-none truncate transition-colors",
                    isCurrent && (darkMode ? "text-white font-semibold cursor-default" : "text-foreground font-semibold cursor-default"),
                    isDone && !isCurrent && (darkMode ? "text-white/38 hover:text-white/65 cursor-pointer" : "text-muted-foreground/70 hover:text-foreground/70 cursor-pointer"),
                    !isCurrent && !isDone && (darkMode ? "text-white/18 cursor-default" : "text-muted-foreground/40 cursor-default"),
                  )}
                >
                  {label}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}

// Reset to intro on module change; isResettingRef suppresses scroll-sync for 600ms so the reset sticks.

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

  // ── viewingIndex: which block is visually centered ──
  // Initialise from currentBlockIndex so first render is always correct.
  const [viewingIndex, setViewingIndex] = useState(currentBlockIndex);
  const blockScrollRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const prevModuleIdRef = useRef(moduleId);
  const isResettingRef = useRef(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const safeIndex = Math.min(Math.max(0, currentBlockIndex), Math.max(0, blocks.length - 1));

  useEffect(() => {
    setHideNav(true);
    return () => setHideNav(false);
  }, [setHideNav]);

  if (prevModuleIdRef.current !== moduleId) {
    prevModuleIdRef.current = moduleId;

    // Suppress scroll-sync listener immediately (synchronous).
    isResettingRef.current = true;
    setViewingIndex(0);
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
  }

  useEffect(() => {
    if (!isResettingRef.current) return;
    blockScrollRef.current && (blockScrollRef.current.scrollTop = 0);
    const scrollTimer = setTimeout(() => {
      sectionRefs.current[0]?.scrollIntoView({ behavior: "auto", block: "start" });
    }, 32);
    resetTimerRef.current = setTimeout(() => { isResettingRef.current = false; }, 600);
    return () => {
      clearTimeout(scrollTimer);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    };
  }, [moduleId]);

  useEffect(() => {
    if (!isResettingRef.current && currentBlockIndex > viewingIndex) {
      setViewingIndex(currentBlockIndex);
    }
  }, [currentBlockIndex, viewingIndex]);

  useEffect(() => {
    const el = blockScrollRef.current;
    if (!el) return;

    const onScroll = () => {
      // Skip while module reset is in progress.
      if (isResettingRef.current) return;

      const viewCenter = el.scrollTop + el.clientHeight / 2;
      let best = 0, bestDist = Infinity;

      sectionRefs.current.forEach((s, i) => {
        if (!s) return;
        const dist = Math.abs(s.offsetTop + s.offsetHeight / 2 - viewCenter);
        if (dist < bestDist) { bestDist = dist; best = i; }
      });

      // Never go above safeIndex in the rail highlight.
      setViewingIndex(prev => (best <= safeIndex ? best : prev));
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener("scroll", onScroll);
  }, [blocks.length, safeIndex]);

  const handleMarkComplete = useCallback((blockId: string) => {
    const idx = blocks.findIndex(b => getBlockId(b) === blockId);
    onBlockComplete(blockId);
    if (idx >= 0 && idx < blocks.length - 1) {
      setViewingIndex(idx + 1);
      setTimeout(() => {
        sectionRefs.current[idx + 1]?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 120);
    }
  }, [onBlockComplete, blocks]);

  const handleRailSelect = useCallback((i: number) => {
    setViewingIndex(i);
    setTimeout(() => {
      sectionRefs.current[i]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  }, []);

  if (blocks.length === 0) return null;

  return (
    <div className={`w-full min-w-0 ${darkMode ? "dark" : ""}`}>
      <div className={cn("h-screen w-full flex overflow-hidden", darkMode ? "bg-background" : "bg-white")}>

        {/* LEFT: full-height lesson rail */}
        {blocks.length > 1 && (
          <LessonRail
            blocks={blocks}
            viewingIndex={viewingIndex}
            safeIndex={safeIndex}
            darkMode={darkMode}
            onBack={onBack}
            onSelect={handleRailSelect}
          />
        )}

        {/* RIGHT: scrollable block content */}
        <div className="flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden">

          {/* Sticky topbar */}
          <div className={cn(
            "sticky top-0 z-40 flex items-center justify-between px-6 py-3 shrink-0 border-b backdrop-blur-sm",
            darkMode ? "bg-background/85 border-white/[0.06]" : "bg-white/85 border-border",
          )}>
            <div className={cn("text-[12px] flex items-center gap-2", darkMode ? "text-white/30" : "text-muted-foreground/50")}>
              <Building2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Floor {viewingIndex + 1}</span>
              <span className={darkMode ? "text-white/45" : "text-muted-foreground/70"}>
                · {blocks[viewingIndex]?.title ?? ""}
              </span>
            </div>
            <span className={cn("text-[11.5px] tabular-nums", darkMode ? "text-white/25" : "text-muted-foreground/45")}>
              {viewingIndex + 1} / {blocks.length}
            </span>
          </div>

          {/* Block sections */}
          <div ref={blockScrollRef} className="flex-1 overflow-y-auto overflow-x-hidden">
            {blocks.map((b, index) => {
              const blockId     = getBlockId(b);
              const isCompleted = completedBlockIds.has(blockId);
              const isLocked    = index > safeIndex;
              const isFocus     = index === viewingIndex;
              const isUpcoming  = index === viewingIndex + 1;
              const isImmersive = isImmersiveBlock(b);

              return (
                <section
                  key={blockId}
                  ref={el => { sectionRefs.current[index] = el; }}
                  className={cn(
                    "relative flex flex-col justify-center px-6 sm:px-10",
                    isImmersive ? "py-8" : "py-12 min-h-[85vh]",
                  )}
                >
                  <motion.div
                    className="relative z-10 mx-auto w-full max-w-5xl"
                    initial={false}
                    animate={{
                      opacity: isLocked ? 0.4 : isFocus ? 1 : isUpcoming ? 0.52 : 1,
                      scale:   isFocus ? 1 : isUpcoming ? 0.97 : 1,
                    }}
                    transition={{ duration: 0.35, ease: [0.25, 0.1, 0.25, 1] }}
                  >
                    {/* Floor label */}
                    <div className={cn("flex items-center gap-1.5 mb-2", darkMode ? "text-white/40" : "text-foreground/55")}>
                      <Building2 className={cn("w-3.5 h-3.5 shrink-0", darkMode ? "text-white/25" : "text-foreground/35")} strokeWidth={1.7} />
                      <span className="text-[12px] font-medium tracking-[0.01em]">
                        Floor {index + 1}: {b.title}
                      </span>
                    </div>

                    <div className={cn("rounded-2xl transition-all duration-300", darkMode ? "hatch-blocks-flat" : "hatch-blocks-light")}>
                      {isLocked ? (
                        <LockedBlockPlaceholder onGoPrevious={() => handleRailSelect(index - 1)} />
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
        </div>
      </div>
    </div>
  );
}