"use client";

import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { LessonShell } from "./components/LessonShell";
import { isReadScreenType } from "./standardReadTypes";
import { ScreenContent } from "./screens/ScreenContent";
import { ArenaIntro } from "./screens/ArenaIntro";
import type { ModuleAssessmentUiPhase } from "./screens/ModuleAssessment";
import type { ModuleFlowConfig, Screen } from "./screenFlowTypes";
import { clearAssessmentQueryParams } from "./clearAssessmentQueryParams";
import {
  clearModuleFlowIndex,
  getModuleAssessmentSessionId,
  getModuleFlowIndex,
  setModuleAssessmentSessionId as persistModuleAssessmentSessionId,
  setModuleFlowIndex,
} from "../progressStorage";
import { resolveLessonTopBarProgressPercent } from "./lessonTopBarProgress";

function resolveInitialFlowIndex(
  moduleId: string,
  screens: Screen[],
  initialBlockId?: string | null,
  opts?: { preferIntroWhenFresh?: boolean; hasCompletedWork?: boolean },
): number {
  if (initialBlockId) {
    const idx = screens.findIndex((s) => s.id === initialBlockId);
    if (idx >= 0) {
      // Opening a module fresh should land on the overview, not skip past intro.
      if (
        opts?.preferIntroWhenFresh &&
        !opts.hasCompletedWork &&
        screens[0]?.type === "intro" &&
        idx > 0
      ) {
        return 0;
      }
      return idx;
    }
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
  /**
   * Block IDs already completed (API + local). Lets reps revisit finished lessons
   * without redoing the step before Continue unlocks.
   */
  completedBlockIds?: string[];
  /** Footer CTA on the module complete celebration screen (e.g. "Next module"). */
  moduleCompleteLabel?: string;
  /** Top bar title (e.g. "Module 1 — Introduction"). */
  headerTitle?: string;
  /** Inputs for measured top-bar % (completed work / course lessons). */
  progressSource?: {
    courseId: string;
    course: import("../types").Course | null;
    module: import("../types").Module;
  };
  /** Module position in the course (1-based) for the intro overview. */
  moduleIndex?: number | null;
  totalModules?: number | null;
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
  completedBlockIds,
  moduleCompleteLabel = "Next module",
  headerTitle,
  progressSource,
  moduleIndex = null,
  totalModules = null,
}: ScreenFlowRendererProps) {
  const router = useRouter();
  const screens = flow.screens;
  const completedSet = useMemo(
    () => new Set((completedBlockIds ?? []).map((id) => id.trim()).filter(Boolean)),
    [completedBlockIds],
  );
  const [currentIndex, setCurrentIndex] = useState(() =>
    resolveInitialFlowIndex(flow.moduleId, screens, initialBlockId, {
      preferIntroWhenFresh: true,
      hasCompletedWork: (completedBlockIds?.length ?? 0) > 0,
    }),
  );
  const [stepComplete, setStepComplete] = useState(false);
  /** Passed to module_assessment_report when call ends in-module (no URL query). */
  const [moduleAssessmentSessionId, setModuleAssessmentSessionId] = useState<string | null>(() =>
    getModuleAssessmentSessionId(flow.moduleId),
  );
  const [assessmentUiPhase, setAssessmentUiPhase] =
    useState<ModuleAssessmentUiPhase>("brief");
  const assessmentStartCallRef = useRef<(() => void) | null>(null);
  const assessmentAbortRef = useRef<(() => void) | null>(null);

  // Remount / module switch: restore session id so mentor debrief is not empty.
  useEffect(() => {
    setModuleAssessmentSessionId(getModuleAssessmentSessionId(flow.moduleId));
  }, [flow.moduleId]);

  const registerAssessmentStartCall = useCallback((start: (() => void) | null) => {
    assessmentStartCallRef.current = start;
  }, []);

  const registerAssessmentAbort = useCallback((abort: (() => void) | null) => {
    assessmentAbortRef.current = abort;
  }, []);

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
  const screenAlreadyCompleted = Boolean(
    screen?.id?.trim() && completedSet.has(screen.id.trim()),
  );

  // Revisit / step-back onto a finished lesson: unlock Continue without redoing the activity.
  useEffect(() => {
    const id = screens[currentIndex]?.id?.trim();
    if (id && completedSet.has(id)) {
      setStepComplete(true);
    }
  }, [currentIndex, screens, completedSet]);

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
    screen?.type === "arena_mentor" ||
    isModuleAssessmentReportScreen ||
    // Briefing: Continue starts the call (same as Start assessment).
    (isModuleAssessmentScreen &&
      (assessmentUiPhase === "brief" || assessmentUiPhase === "complete"));
  const canContinue =
    uiTestMode ||
    stepComplete ||
    screenAlreadyCompleted ||
    isCompleteScreen ||
    isIntroScreen ||
    canContinueWithoutStep;

  const hideFooterForScreen =
    (isIntroScreen && !isArenaIntroScreen) ||
    screen?.type === "situation_brief" ||
    screen?.type === "situation_brief_2";
  const hideFooter = uiTestMode ? false : hideFooterForScreen;
  const isLessonVideoScreen = screen?.type === "lesson_video";
  /** Call UI docks above ActionBar; mentor debrief owns its composer clearance.
   * Lesson video fills the viewport — no scroll pad. */
  const flushMainPad: boolean | "none" =
    isModuleAssessmentReportScreen
      ? "none"
      : isLessonVideoScreen || (isIntroScreen && !isArenaIntroScreen)
        ? true
        : !uiTestMode &&
            isModuleAssessmentScreen &&
            (assessmentUiPhase === "mic" || assessmentUiPhase === "session");
  /** Mic allow / live call: keep Back (wired to hangUp abort), hide Continue. */
  const assessmentLive =
    isModuleAssessmentScreen &&
    (assessmentUiPhase === "mic" || assessmentUiPhase === "session");
  const showContinue =
    uiTestMode ||
    !isModuleAssessmentScreen ||
    !assessmentLive;
  const continueLabel = uiTestMode
    ? "Skip"
    : isCompleteScreen
      ? moduleCompleteLabel
      : isModuleAssessmentScreen &&
          assessmentUiPhase === "brief" &&
          !screenAlreadyCompleted
        ? "Start assessment"
        : "Continue";

  useEffect(() => {
    if (!isModuleAssessmentScreen) {
      setAssessmentUiPhase("brief");
      assessmentStartCallRef.current = null;
      assessmentAbortRef.current = null;
    }
  }, [isModuleAssessmentScreen, currentIndex]);

  const handleStepComplete = useCallback(
    (passed?: boolean) => {
      void passed;
      setStepComplete(true);
    },
    [],
  );

  const handleWrong = useCallback(() => {
    // Answer feedback stays in-screen; footer stays normal.
  }, []);

  const handleCorrect = useCallback(() => {
    // Answer feedback stays in-screen; footer stays normal.
  }, []);

  const handleAssessmentCallFinished = useCallback(
    (sessionId: string) => {
      const sid = sessionId.trim();
      if (sid) {
        persistModuleAssessmentSessionId(flow.moduleId, sid);
        setModuleAssessmentSessionId(sid);
      }
      const leavingId = screens[currentIndex]?.id?.trim();
      if (leavingId && onBlockComplete) onBlockComplete(leavingId);
      setCurrentIndex((i) => i + 1);
      setStepComplete(false);
    },
    [screens, currentIndex, onBlockComplete, flow.moduleId],
  );

  const handleContinue = useCallback(() => {
    // Assessment briefing: start the call — unless this block was already completed
    // (back/revisit), or the call just finished (phase "complete" / URL done).
    if (screens[currentIndex]?.type === "module_assessment" && !uiTestMode) {
      const assessmentId = screens[currentIndex]?.id?.trim();
      const assessmentAlreadyDone = Boolean(
        assessmentId && completedSet.has(assessmentId),
      );
      if (assessmentUiPhase === "mic" || assessmentUiPhase === "session") {
        return;
      }
      if (
        assessmentUiPhase === "brief" &&
        !assessmentAlreadyDone
      ) {
        assessmentStartCallRef.current?.();
        return;
      }
      // Revisit / complete without in-memory id: hydrate from localStorage before report.
      const liveSid = moduleAssessmentSessionId?.trim() || "";
      const persistedSid = getModuleAssessmentSessionId(flow.moduleId)?.trim() || "";
      const sid = liveSid || persistedSid;
      if (sid) {
        if (!liveSid) setModuleAssessmentSessionId(sid);
      } else {
        // No session to debrief — start (or re-start) the assessment call instead of
        // advancing into an empty "No assessment session found" report.
        assessmentStartCallRef.current?.();
        return;
      }
      // "complete", already done, or unknown → advance to report / next screen below
    }

    const leaving = screens[currentIndex];
    const leavingId = leaving?.id?.trim();
    if (leavingId && onBlockComplete) {
      onBlockComplete(leavingId);
    }

    // Celebration screen → finish module and go to next module (or course hub).
    if (leaving?.type === "complete") {
      clearModuleFlowIndex(flow.moduleId);
      // Keep assessment session id until complete succeeds (parent clears on success path).
      onCompleteModule();
      return;
    }

    const leavingReport = leaving?.type === "module_assessment_report";
    if (leavingReport) {
      // Keep session id for complete_module / debrief retry; only clear URL noise.
      clearAssessmentQueryParams(router);
    }
    if (currentIndex >= total - 1) {
      clearModuleFlowIndex(flow.moduleId);
      onCompleteModule();
      return;
    }
    setCurrentIndex((i) => i + 1);
    setStepComplete(false);
  }, [
    currentIndex,
    total,
    onCompleteModule,
    onBlockComplete,
    screens,
    flow.moduleId,
    uiTestMode,
    assessmentUiPhase,
    completedSet,
    moduleAssessmentSessionId,
    router,
  ]);

  const handleStepBack = useCallback(() => {
    // Live assessment: hang up + return to briefing — do not change flow index
    // (that unmounts the voice surface with disconnect-only and orphans the session).
    if (
      screens[currentIndex]?.type === "module_assessment" &&
      (assessmentUiPhase === "mic" || assessmentUiPhase === "session")
    ) {
      assessmentAbortRef.current?.();
      return;
    }
    if (currentIndex <= 0) return;
    setCurrentIndex((i) => i - 1);
    setStepComplete(false);
  }, [currentIndex, screens, assessmentUiPhase]);

  const screenTitle = getScreenTitle(screen);
  const topTitle = headerTitle ?? screenTitle;
  const topProgressPct = useMemo(() => {
    if (!progressSource) return 0;
    return resolveLessonTopBarProgressPercent({
      courseId: progressSource.courseId,
      course: progressSource.course,
      module: progressSource.module,
      completedBlockIds: completedBlockIds ?? [],
      currentFlowIndex: currentIndex,
      currentBlockId: screen?.id ?? null,
    });
  }, [progressSource, completedBlockIds, currentIndex, screen?.id]);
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

  return (
    <LessonShell
      progressPercent={topProgressPct}
      headerTitle={topTitle}
      currentIndex={currentIndex}
      totalScreens={total}
      screenTitle={screenTitle}
      onBack={onBack}
      onContinue={handleContinue}
      onStepBack={
        assessmentLive || currentIndex > 0 ? handleStepBack : undefined
      }
      continueDisabled={!canContinue}
      continueLabel={continueLabel}
      showBackButton={assessmentLive || currentIndex > 0}
      hideFooter={hideFooter}
      flushMainPad={flushMainPad}
      showContinue={showContinue}
      minimalHeader={minimalHeader}
      hideHeader={isIntroScreen && !isArenaIntroScreen}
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
            isLessonVideoScreen
              ? "flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden"
              : isReadScreen
                ? "w-full flex flex-col"
                : isIntroScreen
                  ? "w-full min-h-0 flex flex-col flex-1"
                  : screen?.type === "arena_mentor" ||
                      isModuleAssessmentScreen ||
                      isModuleAssessmentReportScreen
                    ? "w-full min-h-0 flex flex-col flex-1"
                    : "w-full min-h-0 flex flex-col flex-1"
          }
        >
          <div
            className={
              isLessonVideoScreen
                ? "flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden"
                : isReadScreen
                  ? "w-full flex flex-col min-w-0"
                  : screen?.type === "arena_mentor" ||
                      isModuleAssessmentScreen ||
                      isModuleAssessmentReportScreen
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
                  isModuleAssessmentScreen ||
                  isModuleAssessmentReportScreen ||
                  screen?.type === "situation_brief" ||
                  screen?.type === "situation_brief_2"
                    ? handleContinue
                    : undefined
                }
                moduleId={flow.moduleId}
                moduleAssessmentSessionId={moduleAssessmentSessionId}
                onModuleAssessmentCallFinished={handleAssessmentCallFinished}
                onRegisterAssessmentStartCall={registerAssessmentStartCall}
                onRegisterAssessmentAbort={registerAssessmentAbort}
                onAssessmentUiPhaseChange={setAssessmentUiPhase}
                onBack={onBack}
                backLabel={backLabel ?? "Back to course"}
                moduleIndex={moduleIndex}
                totalModules={totalModules}
                estimatedMinutes={progressSource?.module.estMinutes ?? null}
                overviewProgressPercent={
                  moduleIndex != null && totalModules != null && totalModules > 0
                    ? Math.min(
                        100,
                        Math.round(
                          ((Math.max(0, moduleIndex - 1) + topProgressPct / 100) /
                            totalModules) *
                            100,
                        ),
                      )
                    : topProgressPct
                }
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
