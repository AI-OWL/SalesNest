"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { setModuleAssessmentSessionId as persistModuleAssessmentSessionId } from "@/features/hatch-course-rooms/progressStorage";
import { LessonShell } from "@/features/hatch-course-rooms/screenFlow";
import { ScreenContent } from "@/features/hatch-course-rooms/screenFlow/screens/ScreenContent";
import type { ModuleFlowConfig, Screen } from "@/features/hatch-course-rooms/screenFlow/screenFlowTypes";
import { filterTutorWelcomeIfCoachOff } from "@/features/hatch-course-rooms/screenFlow/skipLessonVideoScreens";
import { useHatchLearnerPreferencesStore } from "@/store/hatchLearnerPreferencesStore";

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
  const [moduleAssessmentSessionId, setModuleAssessmentSessionId] = useState<string | null>(null);

  const coachEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  const screens = useMemo(
    () => filterTutorWelcomeIfCoachOff(flow.screens, coachEnabled),
    [flow.screens, coachEnabled],
  );
  const total = screens.length;
  const tutorNavRef = useRef<{
    onContinue: () => "consumed" | "done";
    onBack: () => "consumed" | "done";
    continueLabel?: string;
  } | null>(null);
  const [navContinueLabel, setNavContinueLabel] = useState<string | null>(null);

  const registerTutorNav = useCallback(
    (
      handlers: {
        onContinue: () => "consumed" | "done";
        onBack: () => "consumed" | "done";
        continueLabel?: string;
      } | null,
    ) => {
      tutorNavRef.current = handlers;
      setNavContinueLabel(handlers?.continueLabel ?? null);
    },
    [],
  );

  useEffect(() => {
    setCurrentIndex((i) => Math.min(Math.max(0, i), Math.max(0, total - 1)));
  }, [total]);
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

  const handleStepComplete = useCallback((_passed?: boolean) => {
    setStepComplete(true);
  }, []);

  const handleWrong = useCallback(() => {
    // Answer feedback stays in-screen; footer stays normal.
  }, []);

  const handleAssessmentCallFinished = useCallback(
    (sessionId: string) => {
      const sid = sessionId.trim();
      if (sid && flow.moduleId) {
        persistModuleAssessmentSessionId(flow.moduleId, sid);
      }
      setModuleAssessmentSessionId(sid || null);
      setCurrentIndex((i) => i + 1);
      setStepComplete(false);
    },
    [flow.moduleId],
  );

  const handleContinue = useCallback(() => {
    const tutorContinue = tutorNavRef.current?.onContinue;
    if (tutorContinue) {
      const result = tutorContinue();
      if (result === "consumed") {
        setStepComplete(false);
        return;
      }
      tutorNavRef.current = null;
      setNavContinueLabel(null);
    }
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
  // Admin preview: show position through this module's real screens (not a fake course %).
  const previewProgressPct =
    total > 0 ? Math.min(100, Math.max(0, Math.round(((currentIndex + 1) / total) * 100))) : 0;
  const isArenaFlow = flow.moduleId === "mod-perfect-process-arena";
  const isArenaExperienceScreen =
    screen?.type === "situation_brief" ||
    screen?.type === "situation_brief_2" ||
    screen?.type === "arena_call" ||
    screen?.type === "arena_mentor" ||
    screen?.type === "complete";
  const minimalHeader = isArenaFlow && isArenaExperienceScreen;

  /** Embedded admin learner preview: keep the top bar minimal (no AI). */
  const topBarRightCluster = embedded ? null : onOpenAi ? (
    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={onOpenAi}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label="Open Hatch assistant"
      >
        <span>Hatch</span>
      </button>
    </div>
  ) : null;

  return (
    <LessonShell
      progressPercent={previewProgressPct}
      headerTitle={screenTitle}
      currentIndex={currentIndex}
      totalScreens={total}
      screenTitle={screenTitle}
      onBack={onBack}
      onContinue={handleContinue}
      onStepBack={currentIndex > 0 ? handleStepBack : undefined}
      continueDisabled={!canContinue}
      continueLabel={navContinueLabel ?? "Continue"}
      showBackButton={currentIndex > 0}
      hideFooter={
        (isIntroScreen && !isArenaIntroScreen) ||
        screen?.type === "situation_brief" ||
        screen?.type === "situation_brief_2" ||
        screen?.type === "module_assessment" ||
        screen?.type === "module_assessment_report"
      }
      minimalHeader={minimalHeader}
      topBarRightAction={topBarRightCluster ?? undefined}
      embedded={embedded}
      embeddedBackLabel={embeddedBackLabel}
    >
      <div className="relative min-h-0 w-full flex-1">
        <AnimatePresence initial={false} mode="wait">
          <motion.div
            key={screen?.id ?? `idx-${currentIndex}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0 } }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            className={
              isIntroScreen || screen?.type === "arena_mentor"
                ? "absolute inset-0 flex w-full min-h-0 flex-col"
                : "absolute inset-0 flex w-full min-h-0 flex-col"
            }
          >
            <div
              className={
                screen?.type === "arena_mentor"
                  ? "flex min-h-0 w-full flex-1 flex-col"
                  : isIntroScreen
                  ? "flex min-h-0 min-w-0 w-full flex-1 flex-col"
                  : isArenaScreen && !isArenaIntroScreen
                  ? "flex min-h-0 w-full flex-1 flex-col px-3 py-4 sm:px-4"
                  : "flex min-h-0 w-full flex-1 flex-col"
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
                  onRegisterTutorNav={registerTutorNav}
                  variant="learner"
                  moduleAssessmentSessionId={moduleAssessmentSessionId}
                  onModuleAssessmentCallFinished={handleAssessmentCallFinished}
                />
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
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
  if (screen.type === "note_icp_verify") return "Prospect check";
  if (screen.type === "note_personality_adapt") return "Personality mindset";
  if (screen.type === "quiz") return "Quiz";
  if (screen.type === "module_assessment") return "Module assessment";
  if (screen.type === "module_assessment_report") return "Mentor debrief";
  if (screen.type === "complete") return "Complete";
  if (screen.type === "activity_qualification_funnel") return "Person-fit qualification";
  if (screen.type === "activity_linkedin_autopsy") return "LinkedIn profile";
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

