"use client";

import { useState, useCallback, useEffect } from "react";
import { ChevronLeft } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { LessonShell } from "./components/LessonShell";
import { isReadScreenType } from "./standardReadTypes";
import { ScreenContent } from "./screens/ScreenContent";
import { ArenaIntro } from "./screens/ArenaIntro";
import { ModuleAssessment } from "./screens/ModuleAssessment";
import { ModuleAssessmentReport } from "./screens/ModuleAssessmentReport";
import type { ModuleAssessmentReportScreen, ModuleFlowConfig, Screen } from "./screenFlowTypes";
import {
  clearModuleFlowIndex,
  getModuleFlowIndex,
  setModuleFlowIndex,
} from "../progressStorage";

function resolveInitialFlowIndex(
  moduleId: string,
  screens: Screen[],
  initialBlockId?: string | null,
): number {
  if (initialBlockId) {
    const idx = screens.findIndex((s) => s.id === initialBlockId);
    if (idx >= 0) return idx;
  }
  return getModuleFlowIndex(moduleId);
}

export interface ScreenFlowRendererProps {
  flow: ModuleFlowConfig;
  onBack: () => void;
  onCompleteModule: () => void;
  /** Persist a lesson/block as completed when the learner continues past it. */
  onBlockComplete?: (blockId: string) => void;
  /** Open directly on this content block (library lesson preview). */
  initialBlockId?: string | null;
  /** Override top back label (library admin preview). */
  backLabel?: string;
  /** When true, footer Continue is always enabled so blocks can be skimmed for UI review. */
  uiTestMode?: boolean;
}

function UiTestSkipButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="absolute right-4 top-4 z-20 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-xs font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s2)]"
    >
      Skip block →
    </button>
  );
}

export function ScreenFlowRenderer({
  flow,
  onBack,
  onCompleteModule,
  onBlockComplete,
  initialBlockId = null,
  backLabel,
  uiTestMode = false,
}: ScreenFlowRendererProps) {
  const screens = flow.screens;
  const [currentIndex, setCurrentIndex] = useState(() =>
    resolveInitialFlowIndex(flow.moduleId, screens, initialBlockId),
  );
  const [stepComplete, setStepComplete] = useState(false);
  const [successFlash, setSuccessFlash] = useState(false);
  const [failFlash, setFailFlash] = useState(false);
  /** Passed to module_assessment_report when call ends in-module (no URL query). */
  const [moduleAssessmentSessionId, setModuleAssessmentSessionId] = useState<string | null>(null);

  const total = screens.length;
  useEffect(() => {
    if (total <= 0) return;
    if (initialBlockId) {
      const idx = screens.findIndex((s) => s.id === initialBlockId);
      if (idx >= 0) {
        setCurrentIndex(idx);
        return;
      }
    }
    setCurrentIndex((prev) => Math.min(Math.max(prev, 0), total - 1));
  }, [total, flow.moduleId, initialBlockId, screens]);

  useEffect(() => {
    if (total <= 0) return;
    setModuleFlowIndex(flow.moduleId, Math.min(currentIndex, total - 1), total);
  }, [flow.moduleId, currentIndex, total]);

  // Backfill: screens before the saved position are treated as completed (syncs course structure).
  useEffect(() => {
    if (!onBlockComplete || total <= 0) return;
    const idx = Math.min(currentIndex, total - 1);
    for (let i = 0; i < idx; i++) {
      const id = screens[i]?.id?.trim();
      if (id) onBlockComplete(id);
    }
    // Only when entering / restoring a module — not on every index tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-shot backfill per module
  }, [flow.moduleId]);

  const screen = screens[currentIndex];
  const isReadScreen = screen ? isReadScreenType(screen.type) : false;
  const isCompleteScreen = screen?.type === "complete";
  const isIntroScreen = screen?.type === "intro";
  const isArenaIntroScreen = screen?.type === "arena_intro";
  const isModuleAssessmentScreen = screen?.type === "module_assessment";
  const isModuleAssessmentReportScreen = screen?.type === "module_assessment_report";
  const isArenaScreen =
    isArenaIntroScreen ||
    screen?.type === "situation_brief" ||
    screen?.type === "situation_brief_2" ||
    screen?.type === "arena_call" ||
    screen?.type === "arena_mentor";
  const canContinueWithoutStep =
    screen?.type === "arena_intro" ||
    screen?.type === "arena_call" ||
    screen?.type === "arena_mentor";
  const canContinue =
    uiTestMode ||
    stepComplete ||
    isCompleteScreen ||
    isIntroScreen ||
    canContinueWithoutStep;

  const hideFooterForScreen =
    (isIntroScreen && !isArenaIntroScreen) ||
    screen?.type === "situation_brief" ||
    screen?.type === "situation_brief_2";
  const hideFooter = uiTestMode ? false : hideFooterForScreen;
  const continueLabel = uiTestMode ? "Skip" : "Continue";

  const handleStepComplete = useCallback(
    (passed?: boolean) => {
      setStepComplete(true);
      // When step completes with an explicit fail (e.g. Qualification Funnel round fail), show red bar only
      if (passed === false) {
        setFailFlash(true);
        setSuccessFlash(false);
        return;
      }
      // No green bar / celebrations for read or intro blocks — only for activities/quizzes when passed
      if (
        !isReadScreenType(screen?.type ?? "") &&
        screen?.type !== "note_icp_verify" &&
        screen?.type !== "note_personality_adapt" &&
        screen?.type !== "intro" &&
        screen?.type !== "arena_intro" &&
        screen?.type !== "situation_brief" &&
        screen?.type !== "situation_brief_2" &&
        screen?.type !== "arena_call" &&
        screen?.type !== "arena_mentor" &&
        screen?.type !== "module_assessment" &&
        screen?.type !== "module_assessment_report"
      ) {
        setSuccessFlash(true);
        setFailFlash(false);
      }
    },
    [screen?.type],
  );

  const handleWrong = useCallback(() => {
    setFailFlash(true);
    setSuccessFlash(false);
  }, []);

  const handleCorrect = useCallback(() => {
    setSuccessFlash(true);
    setFailFlash(false);
  }, []);

  const handleAssessmentCallFinished = useCallback(
    (sessionId: string) => {
      setModuleAssessmentSessionId(sessionId.trim());
      setSuccessFlash(false);
      setFailFlash(false);
      const leavingId = screens[currentIndex]?.id?.trim();
      if (leavingId && onBlockComplete) onBlockComplete(leavingId);
      setCurrentIndex((i) => i + 1);
      setStepComplete(false);
    },
    [screens, currentIndex, onBlockComplete],
  );

  const handleContinue = useCallback(() => {
    setSuccessFlash(false);
    setFailFlash(false);
    const leaving = screens[currentIndex];
    const leavingId = leaving?.id?.trim();
    if (leavingId && onBlockComplete) {
      onBlockComplete(leavingId);
    }
    const leavingReport = leaving?.type === "module_assessment_report";
    if (currentIndex >= total - 1) {
      if (leavingReport) setModuleAssessmentSessionId(null);
      clearModuleFlowIndex(flow.moduleId);
      onCompleteModule();
      return;
    }
    if (leavingReport) setModuleAssessmentSessionId(null);
    setCurrentIndex((i) => i + 1);
    setStepComplete(false);
  }, [currentIndex, total, onCompleteModule, onBlockComplete, screens, flow.moduleId]);

  // Clear success flash after 2.5s only while the step is not yet complete (e.g. wrong-answer hint).
  // When stepComplete is true, keep green footer until the user clicks Continue.
  useEffect(() => {
    if (!successFlash) return;
    if (stepComplete) return;
    const t = setTimeout(() => setSuccessFlash(false), 2500);
    return () => clearTimeout(t);
  }, [successFlash, stepComplete]);

  useEffect(() => {
    if (!failFlash) return;
    if (stepComplete) return;
    const t = setTimeout(() => setFailFlash(false), 2500);
    return () => clearTimeout(t);
  }, [failFlash, stepComplete]);

  const handleStepBack = useCallback(() => {
    if (currentIndex <= 0) return;
    if (screens[currentIndex]?.type === "module_assessment_report") {
      setModuleAssessmentSessionId(null);
    }
    setCurrentIndex((i) => i - 1);
    setStepComplete(false);
  }, [currentIndex, screens]);

  const screenTitle = getScreenTitle(screen);
  const isArenaFlow = flow.moduleId === "mod-perfect-process-arena";
  const isArenaExperienceScreen =
    screen?.type === "situation_brief" ||
    screen?.type === "situation_brief_2" ||
    screen?.type === "arena_call" ||
    screen?.type === "arena_mentor" ||
    screen?.type === "complete";
  const minimalHeader = isArenaFlow && isArenaExperienceScreen;

  // Arena intro: full-screen only (no nav, no footer), with arena building and Enter CTA
  if (isArenaIntroScreen && screen && screen.type === "arena_intro") {
    return (
      <div className="fixed inset-0 z-30 flex h-[100dvh] w-full flex-col overflow-hidden bg-[color:var(--bg)]">
        <button
          type="button"
          onClick={onBack}
          className="absolute top-4 left-4 z-20 flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
          aria-label="Back to map"
        >
          <ChevronLeft className="w-5 h-5" />
          Back
        </button>
        {uiTestMode ? <UiTestSkipButton onClick={handleContinue} /> : null}
        <div className="flex-1 min-h-0 flex flex-col">
          <ArenaIntro
            screen={screen}
            onComplete={() => {}}
            onEnterArena={handleContinue}
            fullScreen
          />
        </div>
      </div>
    );
  }

  // Module voice assessment: full-screen immersive briefing + call launch (no lesson chrome)
  if (isModuleAssessmentScreen && screen && screen.type === "module_assessment") {
    return (
      <div className="fixed inset-0 z-30 flex h-[100dvh] w-full flex-col overflow-hidden bg-[color:var(--bg)]">
        <button
          type="button"
          onClick={onBack}
          className="absolute left-4 top-4 z-20 flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
          aria-label="Back"
        >
          <ChevronLeft className="h-5 w-5" />
          Back
        </button>
        {uiTestMode ? <UiTestSkipButton onClick={handleContinue} /> : null}
        <div className="flex min-h-0 flex-1 flex-col pt-12">
          <ModuleAssessment
            screen={screen}
            onComplete={handleContinue}
            moduleId={flow.moduleId}
            onAssessmentCallFinished={handleAssessmentCallFinished}
          />
        </div>
      </div>
    );
  }

  if (isModuleAssessmentReportScreen && screen && screen.type === "module_assessment_report") {
    return (
      <div className="fixed inset-0 z-30 flex h-[100dvh] w-full flex-col overflow-hidden bg-[color:var(--bg)]">
        <button
          type="button"
          onClick={onBack}
          className="absolute left-4 top-4 z-20 flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
          aria-label="Back"
        >
          <ChevronLeft className="h-5 w-5" />
          Back
        </button>
        {uiTestMode ? <UiTestSkipButton onClick={handleContinue} /> : null}
        <div className="flex min-h-0 flex-1 flex-col pt-12">
          <ModuleAssessmentReport
            screen={screen as ModuleAssessmentReportScreen}
            moduleId={flow.moduleId}
            onComplete={handleContinue}
            sessionIdFromFlow={moduleAssessmentSessionId}
          />
        </div>
      </div>
    );
  }

  return (
    <LessonShell
      currentIndex={currentIndex}
      totalScreens={total}
      screenTitle={screenTitle}
      onBack={onBack}
      onContinue={handleContinue}
      onStepBack={currentIndex > 0 ? handleStepBack : undefined}
      continueDisabled={!canContinue}
      continueLabel={continueLabel}
      showBackButton={currentIndex > 0}
      hideFooter={hideFooter}
      successFlash={uiTestMode ? false : successFlash}
      failFlash={uiTestMode ? false : failFlash}
      minimalHeader={minimalHeader}
      backLabel={backLabel}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={currentIndex}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.2 }}
          className={
            isReadScreen
              ? "w-full flex flex-col"
              : isIntroScreen
                ? "w-full min-h-0 flex flex-col flex-1"
                : screen?.type === "arena_mentor"
                  ? "w-full min-h-0 flex flex-col flex-1"
                  : "w-full min-h-0 flex flex-col flex-1"
          }
        >
          <div
            className={
              isReadScreen
                ? "w-full flex flex-col min-w-0"
                : screen?.type === "arena_mentor"
                  ? "w-full flex-1 flex flex-col min-h-0"
                  : isIntroScreen
                    ? "w-full flex-1 flex flex-col min-h-0 min-w-0"
                    : isArenaScreen && !isArenaIntroScreen
                      ? "w-full flex-1 flex flex-col min-h-0 px-3 sm:px-4 py-4"
                      : "w-full flex-1 flex flex-col min-h-0 min-w-0"
            }
          >
            {screen && (
              <ScreenContent
                screen={screen}
                onStepComplete={handleStepComplete}
                onWrong={handleWrong}
                onCorrect={handleCorrect}
                onEnterBuilding={isIntroScreen ? handleContinue : undefined}
                onContinue={
                  isCompleteScreen ||
                  screen?.type === "situation_brief" ||
                  screen?.type === "situation_brief_2"
                    ? handleContinue
                    : undefined
                }
                moduleId={flow.moduleId}
              />
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </LessonShell>
  );
}

function getScreenTitle(screen: Screen | undefined): string | undefined {
  if (!screen) return undefined;
  if (screen.type === "intro") return screen.payload.title;
  if (screen.type === "arena_intro") return screen.payload.title;
  if (screen.type === "situation_brief")
    return `Situation brief · ${screen.payload.stageTitle}`;
  if (screen.type === "situation_brief_2")
    return `Situation brief · ${screen.payload.stageTitle}`;
  if (screen.type === "read") return screen.payload.title;
  if (screen.type === "read_personality_types") return screen.payload.title;
  if (screen.type === "note_icp_verify") return "ICP checkpoint";
  if (screen.type === "note_personality_adapt") return "Personality mindset";
  if (screen.type === "quiz") return "Quiz";
  if (screen.type === "module_assessment") return "Module assessment";
  if (screen.type === "module_assessment_report") return "Mentor debrief";
  if (screen.type === "complete") return "Complete";
  if (screen.type === "activity_qualification_funnel") return "Person-fit qualification";
  if (screen.type === "activity_linkedin_autopsy") return "LinkedIn profile";
  if (screen.type === "activity_personality_jukebox") return "Personality Jukebox";
  if (screen.type === "activity_iceberg_dig") return "Iceberg Dig";
  if (screen.type === "activity_push_or_pause") return "Push or Pause";
  if (screen.type === "activity_wire_tap") return "Wire Tap";
  if (screen.type === "activity_conversation_mix") return "Conversation Mix";
  if ("payload" in screen && screen.payload && typeof screen.payload === "object" && "title" in screen.payload) {
    return (screen.payload as { title?: string }).title;
  }
  return undefined;
}
