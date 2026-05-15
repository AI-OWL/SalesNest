"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import {
  clampFlowIndex,
  completedIdSet,
  isContentScreenId,
  maxAccessibleScreenIndex,
  resolveSequentialInitialIndex,
} from "./sequentialFlow";
import { ChevronLeft } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { LessonShell } from "./components/LessonShell";
import { ScreenContent } from "./screens/ScreenContent";
import { ArenaIntro } from "./screens/ArenaIntro";
import { ModuleAssessment } from "./screens/ModuleAssessment";
import { ModuleAssessmentReport } from "./screens/ModuleAssessmentReport";
import type { ModuleAssessmentReportScreen, ModuleFlowConfig, Screen } from "./screenFlowTypes";

const FLOW_PROGRESS_KEY_PREFIX = "hatch-module-flow-index-";

function flowProgressKey(moduleId: string): string {
  return `${FLOW_PROGRESS_KEY_PREFIX}${moduleId}`;
}

export type FlowInitialNavigation = {
  /** Content block UUID — opens that lesson/screen when it exists in the flow. */
  blockId?: string;
  /** `voice` jumps to module assessment (voice bot) or the last practice-call screen. */
  focus?: "voice" | string;
};

function loadSavedFlowIndex(moduleId: string): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem(flowProgressKey(moduleId));
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

function saveFlowIndex(moduleId: string, index: number): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(flowProgressKey(moduleId), String(Math.max(0, Math.floor(index))));
  } catch {
    // ignore
  }
}

function clearSavedFlowIndex(moduleId: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(flowProgressKey(moduleId));
  } catch {
    // ignore
  }
}

/** Curriculum deep-link: prefer explicit block, then voice/milestone focus, then saved progress. */
function resolveInitialFlowIndex(
  moduleId: string,
  screens: Screen[],
  initialNavigation?: FlowInitialNavigation | null,
): number {
  if (!screens.length) return 0;
  if (initialNavigation?.blockId) {
    const i = screens.findIndex((s) => s.id === initialNavigation.blockId);
    if (i >= 0) return i;
  }
  const f = initialNavigation?.focus;
  if (f === "voice" || f === "milestone") {
    const assessment = screens.findIndex((s) => s.type === "module_assessment");
    if (assessment >= 0) return assessment;
    const calls = screens
      .map((s, idx) => ({ s, idx }))
      .filter((x) => x.s.type === "arena_call");
    const last = calls[calls.length - 1];
    if (last) return last.idx;
  }
  return loadSavedFlowIndex(moduleId);
}

export interface ScreenFlowRendererProps {
  flow: ModuleFlowConfig;
  onBack: () => void;
  onCompleteModule: () => void;
  /** Open a specific lesson or the voice-training step (from course overview links). */
  initialNavigation?: FlowInitialNavigation | null;
  /** Server-backed block completions — enables sequential lesson locking. */
  completedBlockIds?: string[];
  /** Persist block completion when the learner finishes a step. */
  onBlockComplete?: (blockId: string) => void;
}

export function ScreenFlowRenderer({
  flow,
  onBack,
  onCompleteModule,
  initialNavigation = null,
  completedBlockIds,
  onBlockComplete,
}: ScreenFlowRendererProps) {
  const sequentialEnabled = Boolean(completedBlockIds);
  const completedSet = useMemo(
    () => completedIdSet(completedBlockIds),
    [completedBlockIds],
  );

  const [currentIndex, setCurrentIndex] = useState(() => {
    if (sequentialEnabled) {
      return resolveSequentialInitialIndex(
        flow.moduleId,
        flow.screens,
        completedSet,
        initialNavigation,
      );
    }
    return resolveInitialFlowIndex(flow.moduleId, flow.screens, initialNavigation);
  });
  const [stepComplete, setStepComplete] = useState(false);
  const [successFlash, setSuccessFlash] = useState(false);
  const [failFlash, setFailFlash] = useState(false);
  /** Passed to module_assessment_report when call ends in-module (no URL query). */
  const [moduleAssessmentSessionId, setModuleAssessmentSessionId] = useState<string | null>(null);

  const screens = flow.screens;
  const total = screens.length;
  useEffect(() => {
    if (total <= 0) return;
    setCurrentIndex((prev) => {
      const bounded = Math.min(Math.max(prev, 0), total - 1);
      if (!sequentialEnabled) return bounded;
      return clampFlowIndex(bounded, screens, completedSet, {
        voiceFocus:
          initialNavigation?.focus === "voice" || initialNavigation?.focus === "milestone",
      });
    });
  }, [total, flow.moduleId, sequentialEnabled, screens, completedSet, initialNavigation]);

  useEffect(() => {
    if (total <= 0) return;
    saveFlowIndex(flow.moduleId, Math.min(currentIndex, total - 1));
  }, [flow.moduleId, currentIndex, total]);

  const screen = screens[currentIndex];
  const isCompleteScreen = screen?.type === "complete";
  const isReadScreen = screen?.type === "read";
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
    stepComplete ||
    isCompleteScreen ||
    isIntroScreen ||
    canContinueWithoutStep ||
    (isReadScreen && currentIndex > 0);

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
        screen?.type !== "read" &&
        screen?.type !== "read_personality_types" &&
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

  const handleAssessmentCallFinished = useCallback((sessionId: string) => {
    setModuleAssessmentSessionId(sessionId.trim());
    setSuccessFlash(false);
    setFailFlash(false);
    setCurrentIndex((i) => i + 1);
    setStepComplete(false);
  }, []);

  const handleContinue = useCallback(() => {
    setSuccessFlash(false);
    setFailFlash(false);
    const leavingReport = screens[currentIndex]?.type === "module_assessment_report";
    const currentScreen = screens[currentIndex];

    const optimisticCompleted = new Set(completedSet);
    if (
      onBlockComplete &&
      currentScreen &&
      isContentScreenId(currentScreen.id, screens)
    ) {
      onBlockComplete(currentScreen.id);
      optimisticCompleted.add(currentScreen.id);
    }

    if (currentIndex >= total - 1) {
      if (leavingReport) setModuleAssessmentSessionId(null);
      clearSavedFlowIndex(flow.moduleId);
      onCompleteModule();
      return;
    }
    if (leavingReport) setModuleAssessmentSessionId(null);

    const nextRaw = currentIndex + 1;
    if (sequentialEnabled) {
      const next = clampFlowIndex(nextRaw, screens, optimisticCompleted);
      if (next <= currentIndex) {
        setStepComplete(false);
        return;
      }
      setCurrentIndex(next);
    } else {
      setCurrentIndex(nextRaw);
    }
    setStepComplete(false);
  }, [
    currentIndex,
    total,
    onCompleteModule,
    screens,
    flow.moduleId,
    sequentialEnabled,
    completedSet,
    onBlockComplete,
  ]);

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
      showBackButton={currentIndex > 0}
      hideFooter={
        (isIntroScreen && !isArenaIntroScreen) ||
        screen?.type === "situation_brief" ||
        screen?.type === "situation_brief_2"
      }
      successFlash={successFlash}
      failFlash={failFlash}
      minimalHeader={minimalHeader}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={currentIndex}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.2 }}
          className={
            isIntroScreen
              ? "w-full min-h-0 flex flex-col flex-1"
              : screen?.type === "arena_mentor"
                ? "w-full min-h-0 flex flex-col flex-1"
                : "w-full min-h-0 flex flex-col flex-1"
          }
        >
          <div
            className={
              screen?.type === "arena_mentor"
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
  if (screen.type === "activity_discovery_call_scanner") return "Discovery Call Scanner";
  if (screen.type === "activity_personality_jukebox") return "Personality Jukebox";
  if (screen.type === "activity_iceberg_dig") return "Iceberg Dig";
  if (screen.type === "activity_push_or_pause") return "Push or Pause";
  if (screen.type === "activity_wire_tap") return "Wire Tap";
  if (screen.type === "activity_dressing_room") return "Dressing Room";
  if ("payload" in screen && screen.payload && typeof screen.payload === "object" && "title" in screen.payload) {
    return (screen.payload as { title?: string }).title;
  }
  return undefined;
}
