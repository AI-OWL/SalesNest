"use client";

import { useState, useCallback, useEffect } from "react";
import { Moon, Sun, Sparkles } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useHatchLearnTheme } from "@/app/hatch/learn/HatchLearnThemeContext";
import { LessonShell } from "@/features/hatch-course-rooms/screenFlow";
import { ScreenContent } from "@/features/hatch-course-rooms/screenFlow/screens/ScreenContent";
import type { ModuleFlowConfig, Screen } from "@/features/hatch-course-rooms/screenFlow/screenFlowTypes";

export interface AdminScreenFlowRendererProps {
  flow: ModuleFlowConfig;
  onBack: () => void;
  onCompleteModule: () => void;
  onActiveScreenChange?: (screen: Screen | undefined, index: number) => void;
  /** In-page preview: non-fixed shell so admin layout stays visible. */
  embedded?: boolean;
  /** Top bar back label when embedded (default in LessonShell: "Back to editor"). */
  embeddedBackLabel?: string;
  /** Embedded admin preview: open AI assistant (e.g. from parent layout). */
  onOpenAi?: () => void;
}

/**
 * AdminScreenFlowRenderer
 *
 * Thin wrapper around the learner ScreenFlowRenderer logic that additionally
 * reports the currently active screen to the caller so the admin UI can show
 * contextual editing tools for that screen. Unlike the learner arena intro
 * flow, this renderer never goes full-screen — it stays within the admin
 * layout so editor tools remain visible.
 */
export function AdminScreenFlowRenderer({
  flow,
  onBack,
  onCompleteModule,
  onActiveScreenChange,
  embedded = false,
  embeddedBackLabel,
  onOpenAi,
}: AdminScreenFlowRendererProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [stepComplete, setStepComplete] = useState(false);
  const [successFlash, setSuccessFlash] = useState(false);
  const [failFlash, setFailFlash] = useState(false);
  const [moduleAssessmentSessionId, setModuleAssessmentSessionId] = useState<string | null>(null);

  const screens = flow.screens;
  const total = screens.length;
  const screen = screens[currentIndex];
  const isCompleteScreen = screen?.type === "complete";
  const isReadScreen = screen?.type === "read";
  const isIntroScreen = screen?.type === "intro";
  const isArenaIntroScreen = screen?.type === "arena_intro";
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

  const handleStepComplete = useCallback((passed?: boolean) => {
    setStepComplete(true);
    if (passed === false) {
      setFailFlash(true);
      setSuccessFlash(false);
      return;
    }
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
  }, [screen?.type]);

  const handleWrong = useCallback(() => {
    setFailFlash(true);
    setSuccessFlash(false);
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
    if (currentIndex >= total - 1) {
      if (leavingReport) setModuleAssessmentSessionId(null);
      onCompleteModule();
      return;
    }
    if (leavingReport) setModuleAssessmentSessionId(null);
    setCurrentIndex((i) => i + 1);
    setStepComplete(false);
  }, [currentIndex, total, onCompleteModule, screens]);

  // Clear flashes after a short delay
  useEffect(() => {
    if (!successFlash) return;
    const t = setTimeout(() => setSuccessFlash(false), 2500);
    return () => clearTimeout(t);
  }, [successFlash]);

  useEffect(() => {
    if (!failFlash) return;
    const t = setTimeout(() => setFailFlash(false), 2500);
    return () => clearTimeout(t);
  }, [failFlash]);

  const handleStepBack = useCallback(() => {
    if (currentIndex <= 0) return;
    if (screens[currentIndex]?.type === "module_assessment_report") {
      setModuleAssessmentSessionId(null);
    }
    setCurrentIndex((i) => i - 1);
    setStepComplete(false);
  }, [currentIndex, screens]);

  // Notify caller when active screen changes
  useEffect(() => {
    if (onActiveScreenChange) {
      onActiveScreenChange(screen, currentIndex);
    }
  }, [screen, currentIndex, onActiveScreenChange]);

  const screenTitle = getScreenTitle(screen);
  const { darkMode, toggleDarkMode } = useHatchLearnTheme();
  const isArenaFlow = flow.moduleId === "mod-perfect-process-arena";
  const isArenaExperienceScreen =
    screen?.type === "situation_brief" ||
    screen?.type === "situation_brief_2" ||
    screen?.type === "arena_call" ||
    screen?.type === "arena_mentor" ||
    screen?.type === "complete";
  const minimalHeader = isArenaFlow && isArenaExperienceScreen;

  const themeToggle = (
    <button
      type="button"
      onClick={toggleDarkMode}
      className="flex h-9 w-9 items-center justify-center rounded-lg text-foreground hover:bg-muted transition-colors"
      aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
    >
      {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );

  /** Embedded admin learner preview: keep the top bar minimal (no AI / no theme toggle). */
  const topBarRightCluster = embedded ? null : (
    <div className="flex items-center gap-1 shrink-0">
      {onOpenAi && (
        <button
          type="button"
          onClick={onOpenAi}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Open AI assistant"
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">AI</span>
        </button>
      )}
      {themeToggle}
    </div>
  );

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
        screen?.type === "situation_brief_2" ||
        screen?.type === "module_assessment" ||
        screen?.type === "module_assessment_report"
      }
      successFlash={successFlash}
      failFlash={failFlash}
      minimalHeader={minimalHeader}
      topBarRightAction={topBarRightCluster ?? undefined}
      embedded={embedded}
      embeddedBackLabel={embeddedBackLabel}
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
              : "w-full min-h-0 flex flex-col"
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
                : undefined
            }
          >
            {screen && (
              <ScreenContent
                screen={screen}
                onStepComplete={handleStepComplete}
                onWrong={handleWrong}
                onEnterBuilding={isIntroScreen ? handleContinue : undefined}
                onContinue={
                  isCompleteScreen ||
                  screen?.type === "situation_brief" ||
                  screen?.type === "situation_brief_2" ||
                  screen?.type === "module_assessment" ||
                  screen?.type === "module_assessment_report"
                    ? handleContinue
                    : undefined
                }
                moduleId={flow.moduleId}
                variant="admin"
                moduleAssessmentSessionId={moduleAssessmentSessionId}
                onModuleAssessmentCallFinished={handleAssessmentCallFinished}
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
  if (
    "payload" in screen &&
    screen.payload &&
    typeof screen.payload === "object" &&
    "title" in screen.payload
  ) {
    return (screen.payload as { title?: string }).title;
  }
  return undefined;
}

