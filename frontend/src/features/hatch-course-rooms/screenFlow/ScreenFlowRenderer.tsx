"use client";

import { useState, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { LessonShell } from "./components/LessonShell";
import { isReadScreenType } from "./standardReadTypes";
import { ScreenContent } from "./screens/ScreenContent";
import { ArenaIntro } from "./screens/ArenaIntro";
import type { ModuleAssessmentUiPhase } from "./screens/ModuleAssessment";
import type { ModuleFlowConfig, Screen } from "./screenFlowTypes";
import { clearAssessmentQueryParams } from "./clearAssessmentQueryParams";
import { isInteractiveReadPilotModule } from "./interactiveReadPilot";
import { isTutorReadShellModule } from "./tutorShell/tutorReadShellPilot";
import { contentHasSpokenBeats } from "./tutorShell/coach";
import {
  clearModuleFlowIndex,
  getModuleAssessmentSessionId,
  getModuleFlowIndex,
  setModuleAssessmentSessionId as persistModuleAssessmentSessionId,
  setModuleFlowBlockId,
  setModuleFlowIndex,
} from "../progressStorage";
import { resolveLessonTopBarProgressPercent } from "./lessonTopBarProgress";
import {
  findScreenIndexForBlockId,
  parentBlockIdOfScreen,
} from "./expandReadLessons";
import { prefetchCoachBeat, peekSpokenBeatsFromPayload, LessonCoachFrame } from "./tutorShell/coach";
import { LessonTopBarTimerProvider } from "./checkpoints/lessonTopBarTimer";
import {
  filterLessonVideoScreens,
  filterTutorWelcomeIfCoachOff,
  mapFullFlowIndexToLearnerIndex,
} from "./skipLessonVideoScreens";
import { useHatchLearnerPreferencesStore } from "@/store/hatchLearnerPreferencesStore";
import {
  practiceMeetsMinimum,
  useTutorSessionXpStore,
} from "./tutorShell/tutorSessionXp";
import { isKeepAlivePracticeScreen } from "./keepAlivePracticeScreen";
import { cn } from "@/lib/utils";
import { PostReadCheckPopup } from "./checkpoints/PostReadCheckPopup";
import { resolvePostReadCheck } from "./checkpoints/postReadCheck";
import type { PostReadCheck } from "./checkpoints/checkpointQuestionContract";
import { useLessonTimeHeartbeat } from "@/features/hatch-learning/useLessonTimeHeartbeat";

function readPayloadOf(screen: Screen | undefined): Record<string, unknown> | null {
  if (
    !screen ||
    !isReadScreenType(screen.type) ||
    !screen.payload ||
    typeof screen.payload !== "object" ||
    Array.isArray(screen.payload)
  ) {
    return null;
  }
  return screen.payload as Record<string, unknown>;
}

function isCoachReadScreen(
  screen: Screen | undefined,
  flow: ModuleFlowConfig,
): boolean {
  if (!screen || !isReadScreenType(screen.type)) return false;
  // Tutor shell is the default learner read path for all courses.
  // Coach dock/TTS still requires spokenBeats on the payload.
  return (
    isTutorReadShellModule({
      orderIndex: flow.moduleOrderIndex,
      courseTitle: flow.courseTitle,
      courseId: flow.courseId,
    }) || contentHasSpokenBeats(readPayloadOf(screen))
  );
}
function resolveInitialFlowIndex(
  moduleId: string,
  screens: Screen[],
  initialBlockId?: string | null,
  opts?: { preferIntroWhenFresh?: boolean; hasCompletedWork?: boolean },
): number {
  if (initialBlockId) {
    const idx = findScreenIndexForBlockId(screens, initialBlockId);
    if (idx < 0) {
      const direct = screens.findIndex((s) => s.id === initialBlockId);
      if (direct >= 0) {
        if (
          opts?.preferIntroWhenFresh &&
          !opts.hasCompletedWork &&
          screens[0]?.type === "intro" &&
          direct > 0
        ) {
          return 0;
        }
        return direct;
      }
    } else if (idx >= 0) {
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

function resolveLearnerInitialFlowIndex(
  moduleId: string,
  fullScreens: Screen[],
  learnerScreens: Screen[],
  initialBlockId?: string | null,
  opts?: { preferIntroWhenFresh?: boolean; hasCompletedWork?: boolean },
): number {
  const fullIndex = resolveInitialFlowIndex(moduleId, fullScreens, initialBlockId, opts);
  return mapFullFlowIndexToLearnerIndex(fullScreens, fullIndex, learnerScreens);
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
  /** Refresh module after generating a single placeholder lesson. */
  onLessonContentGenerated?: () => void | Promise<void>;
  /** When true, footer Continue is always enabled so blocks can be skimmed for UI review. */
  uiTestMode?: boolean;
  /** MOCK_COURSE_TEMP: skip live voice on module_assessment; debrief uses preview UI. */
  mockAssessmentPreview?: boolean;
  /** MOCK_COURSE_TEMP: skip live voice on module_practice_call (brief UI only). */
  mockPracticePreview?: boolean;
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
  onLessonContentGenerated,
  uiTestMode = false,
  mockAssessmentPreview = false,
  mockPracticePreview = false,
  completedBlockIds,
  moduleCompleteLabel = "Next module",
  headerTitle,
  progressSource,
  moduleIndex = null,
  totalModules = null,
}: ScreenFlowRendererProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const coachEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled);
  const correctCount = useTutorSessionXpStore((s) => s.correctCount);
  const wrongCount = useTutorSessionXpStore((s) => s.wrongCount);
  const resetXpStats = useTutorSessionXpStore((s) => s.resetStats);
  const practiceOk = practiceMeetsMinimum(correctCount, wrongCount);
  const fullScreens = flow.screens;
  const screens = useMemo(
    () => filterTutorWelcomeIfCoachOff(filterLessonVideoScreens(fullScreens), coachEnabled),
    [fullScreens, coachEnabled],
  );
  const completedSet = useMemo(
    () => new Set((completedBlockIds ?? []).map((id) => id.trim()).filter(Boolean)),
    [completedBlockIds],
  );
  const [currentIndex, setCurrentIndex] = useState(() =>
    resolveLearnerInitialFlowIndex(flow.moduleId, fullScreens, filterLessonVideoScreens(fullScreens), initialBlockId, {
      preferIntroWhenFresh: true,
      hasCompletedWork: (completedBlockIds?.length ?? 0) > 0,
    }),
  );
  /** Back into a paginated read should land on its last page, not page 1. */
  const [resumeReadAtLastPage, setResumeReadAtLastPage] = useState(false);
  const [keepAlivePracticeIds, setKeepAlivePracticeIds] = useState<string[]>([]);
  const [lockedPracticeIds, setLockedPracticeIds] = useState<string[]>([]);
  const [stepComplete, setStepComplete] = useState(false);
  /** Bumps on Film Room rematch so knowledge checks rotate to alternate questions. */
  const [rematchNonce, setRematchNonce] = useState(0);
  /** Passed to module_assessment_report when call ends in-module (no URL query). */
  const [moduleAssessmentSessionId, setModuleAssessmentSessionId] = useState<string | null>(() =>
    getModuleAssessmentSessionId(flow.moduleId),
  );
  const [assessmentUiPhase, setAssessmentUiPhase] =
    useState<ModuleAssessmentUiPhase>("brief");
  const [practiceUiPhase, setPracticeUiPhase] =
    useState<import("./screens/ModulePracticeCall").ModulePracticeUiPhase>("brief");
  const assessmentStartCallRef = useRef<(() => void) | null>(null);
  const assessmentAbortRef = useRef<(() => void) | null>(null);
  const practiceStartCallRef = useRef<(() => void) | null>(null);
  const practiceAbortRef = useRef<(() => void) | null>(null);
  const tutorNavRef = useRef<{
    onContinue: () => "consumed" | "done";
    onBack: () => "consumed" | "done";
    continueLabel?: string;
    continueDisabled?: boolean;
  } | null>(null);
  const [navContinueLabel, setNavContinueLabel] = useState<string | null>(null);
  const [tutorContinueDisabled, setTutorContinueDisabled] = useState(false);
  const wasCoachReadRef = useRef(false);
  /** Prevents double Continue (intro CTA + footer / rapid clicks) skipping a screen. */
  const continueLockRef = useRef(false);
  /**
   * Feature 1: block ids that passed the post-read popup this visit.
   * Also seeded from completedSet so remounts / back-nav still skip.
   */
  const postReadClearedRef = useRef<Set<string>>(new Set());
  const [postReadGate, setPostReadGate] = useState<{
    screenId: string;
    check: PostReadCheck;
    fromPlaceholder: boolean;
  } | null>(null);

  // Keep session skip-set aligned with durable completion (forward + back nav).
  useEffect(() => {
    for (const id of completedSet) {
      if (id) postReadClearedRef.current.add(id);
    }
  }, [completedSet]);

  const isPostReadCheckAlreadySatisfied = useCallback(
    (target: Screen | undefined): boolean => {
      if (!target || !isReadScreenType(target.type)) return false;
      const id = target.id?.trim() || "";
      const parent = parentBlockIdOfScreen(target)?.trim() || "";
      if (id && (completedSet.has(id) || postReadClearedRef.current.has(id))) {
        return true;
      }
      if (
        parent &&
        (completedSet.has(parent) || postReadClearedRef.current.has(parent))
      ) {
        return true;
      }
      return false;
    },
    [completedSet],
  );

  const clearTutorNav = useCallback(() => {
    tutorNavRef.current = null;
    setTutorContinueDisabled(false);
  }, []);

  // Remount / module switch: restore session id so mentor debrief is not empty.
  useEffect(() => {
    setModuleAssessmentSessionId(getModuleAssessmentSessionId(flow.moduleId));
  }, [flow.moduleId]);

  const registerAssessmentStartCall = useCallback((start: (() => void) | null) => {
    assessmentStartCallRef.current = start;
  }, []);

  const registerPracticeStartCall = useCallback((start: (() => void) | null) => {
    practiceStartCallRef.current = start;
  }, []);

  const registerPracticeAbort = useCallback((abort: (() => void) | null) => {
    practiceAbortRef.current = abort;
  }, []);

  const handlePracticeCallFinished = useCallback(() => {
    const leavingId = screens[currentIndex]?.id?.trim();
    if (leavingId && onBlockComplete) onBlockComplete(leavingId);
    setStepComplete(true);
  }, [screens, currentIndex, onBlockComplete]);

  const registerAssessmentAbort = useCallback((abort: (() => void) | null) => {
    assessmentAbortRef.current = abort;
  }, []);

  const registerTutorNav = useCallback(
    (
      handlers: {
        onContinue: () => "consumed" | "done";
        onBack: () => "consumed" | "done";
        continueLabel?: string;
        continueDisabled?: boolean;
      } | null,
    ) => {
      tutorNavRef.current = handlers;
      setNavContinueLabel(handlers?.continueLabel ?? null);
      setTutorContinueDisabled(Boolean(handlers?.continueDisabled));
    },
    [],
  );

  const total = screens.length;
  /** Prevents re-jumping to `initialBlockId` after the learner Continues past it. */
  const deepLinkAppliedKeyRef = useRef<string | null>(null);
  /**
   * Stable screen id across list reshuffles (e.g. Hatch Coach on/off filters
   * tutor_welcome). Numeric index alone would point at the next lesson.
   */
  const stableScreenIdRef = useRef<string | null>(null);
  /** Identity of the visible list — changes when coach filter adds/removes screens. */
  const visibleScreenIdsKey = useMemo(
    () => screens.map((s) => s.id).join("\0"),
    [screens],
  );

  // Clamp / deep-link / remount-by-id when the visible list changes.
  // Coach toggles must not advance the learner to a different lesson.
  useLayoutEffect(() => {
    if (total <= 0) return;

    if (initialBlockId) {
      const key = `${flow.moduleId}::${initialBlockId}`;
      if (deepLinkAppliedKeyRef.current !== key) {
        let fullIdx = findScreenIndexForBlockId(fullScreens, initialBlockId);
        if (fullIdx < 0) {
          fullIdx = fullScreens.findIndex((s) => s.id === initialBlockId);
        }
        if (fullIdx >= 0) {
          deepLinkAppliedKeyRef.current = key;
          const mapped = mapFullFlowIndexToLearnerIndex(fullScreens, fullIdx, screens);
          stableScreenIdRef.current = screens[mapped]?.id ?? null;
          setCurrentIndex(mapped);
          return;
        }
      }
    } else {
      deepLinkAppliedKeyRef.current = null;
    }

    const wantedId = stableScreenIdRef.current?.trim() || null;
    if (wantedId) {
      const byId = screens.findIndex((s) => s.id === wantedId);
      if (byId >= 0) {
        if (byId !== currentIndex) setCurrentIndex(byId);
        return;
      }
      // Current screen was filtered out (tutor_welcome while coach off).
      const fullIdx = fullScreens.findIndex((s) => s.id === wantedId);
      const mapped = mapFullFlowIndexToLearnerIndex(
        fullScreens,
        fullIdx >= 0 ? fullIdx : currentIndex,
        screens,
      );
      stableScreenIdRef.current = screens[mapped]?.id ?? null;
      if (mapped !== currentIndex) setCurrentIndex(mapped);
      return;
    }

    const fallback = Math.min(Math.max(currentIndex, 0), total - 1);
    stableScreenIdRef.current = screens[fallback]?.id ?? null;
    if (fallback !== currentIndex) setCurrentIndex(fallback);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- remount only when the visible id list / module / deep-link changes
  }, [total, flow.moduleId, initialBlockId, visibleScreenIdsKey]);

  // After a normal Continue/Back lands on a screen, remember it for the next reshuffle.
  useEffect(() => {
    const id = screens[Math.min(currentIndex, Math.max(0, total - 1))]?.id ?? null;
    if (!id) return;
    if (screens[currentIndex]?.id === id) {
      stableScreenIdRef.current = id;
    }
  }, [screens, currentIndex, total]);

  useEffect(() => {
    if (total <= 0) return;
    const idx = Math.min(currentIndex, total - 1);
    setModuleFlowIndex(flow.moduleId, idx, total);
    const blockId = parentBlockIdOfScreen(screens[idx]);
    setModuleFlowBlockId(flow.moduleId, blockId);
  }, [flow.moduleId, currentIndex, total, screens]);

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
  const parentBlockId = parentBlockIdOfScreen(screen);
  const timeActivity =
    !screen
      ? null
      : isReadScreenType(screen.type)
        ? "reading"
        : screen.type === "quiz" || screen.type === "knowledge_check" || screen.type.startsWith("checkpoint")
          ? "quiz"
          : screen.type === "module_assessment" || screen.type === "arena_call"
            ? "voice"
            : isKeepAlivePracticeScreen(screen)
              ? "practice"
              : "reading";
  useLessonTimeHeartbeat({
    moduleId: flow.moduleId,
    blockId: parentBlockId || screen?.id,
    activityType: timeActivity,
    enrollmentId: searchParams.get("enrollment_id"),
  });
  const screenAlreadyCompleted = Boolean(
    (screen?.id?.trim() && completedSet.has(screen.id.trim())) ||
      (parentBlockId && completedSet.has(parentBlockId)),
  );

  useEffect(() => {
    const id = screen?.id?.trim();
    if (!id || !isKeepAlivePracticeScreen(screen)) return;
    setKeepAlivePracticeIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, [screen]);

  const mountedPracticeScreens = useMemo(() => {
    const ids = new Set(keepAlivePracticeIds);
    const liveId = screen?.id?.trim();
    if (liveId && isKeepAlivePracticeScreen(screen)) ids.add(liveId);
    return screens.filter((s) => ids.has(s.id?.trim() || ""));
  }, [screens, keepAlivePracticeIds, screen]);

  // Pre-assessment: lock Continue until this visit's session is fully passed.
  useEffect(() => {
    const t = screens[currentIndex]?.type;
    if (t === "knowledge_check" || t === "quiz") {
      setStepComplete(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the learner lands on a new screen
  }, [currentIndex]);

  // Revisit / step-back onto a finished lesson: unlock Continue without redoing the activity.
  useEffect(() => {
    const t = screens[currentIndex]?.type;
    if (t === "knowledge_check" || t === "quiz") return;
    const id = screens[currentIndex]?.id?.trim();
    const parent = parentBlockIdOfScreen(screens[currentIndex]);
    if ((id && completedSet.has(id)) || (parent && completedSet.has(parent))) {
      setStepComplete(true);
    }
  }, [currentIndex, screens, completedSet]);

  const isReadScreen = screen ? isReadScreenType(screen.type) : false;
  const tutorReadShellActive = isCoachReadScreen(screen, flow);

  // Leaving a coach read: drop section nav so Continue doesn't stay trapped.
  useLayoutEffect(() => {
    const isCoach = tutorReadShellActive;
    if (wasCoachReadRef.current && !isCoach) {
      clearTutorNav();
    }
    wasCoachReadRef.current = isCoach;
  }, [currentIndex, tutorReadShellActive, clearTutorNav]);
  const isCompleteScreen = screen?.type === "complete";
  const isIntroScreen = screen?.type === "intro";
  const isTutorWelcomeScreen = screen?.type === "tutor_welcome";
  const isArenaIntroScreen = screen?.type === "arena_intro";
  const isModuleAssessmentScreen = screen?.type === "module_assessment";
  const isModulePracticeCallScreen = screen?.type === "module_practice_call";
  const isModuleAssessmentReportScreen = screen?.type === "module_assessment_report";
  const isArenaScreen =
    isArenaIntroScreen ||
    screen?.type === "situation_brief" ||
    screen?.type === "situation_brief_2" ||
    screen?.type === "arena_call" ||
    screen?.type === "arena_mentor";
  const isKnowledgeCheckScreen = screen?.type === "knowledge_check";
  const isPreAssessmentQuiz = screen?.type === "quiz";
  const canContinueWithoutStep =
    screen?.type === "arena_intro" ||
    screen?.type === "arena_call" ||
    screen?.type === "arena_mentor" ||
    isModuleAssessmentReportScreen ||
    // Tutor-read shell paginates via Continue; unlock immediately.
    (isReadScreen && tutorReadShellActive && !tutorContinueDisabled) ||
    // Briefing: Continue starts the call (same as Start assessment).
    (isModuleAssessmentScreen &&
      (assessmentUiPhase === "brief" || assessmentUiPhase === "complete"));
  const canContinue =
    uiTestMode ||
    isCompleteScreen ||
    isIntroScreen ||
    (isKnowledgeCheckScreen || isPreAssessmentQuiz
      ? stepComplete
      : stepComplete || screenAlreadyCompleted || canContinueWithoutStep);

  const hideFooterForScreen =
    (isIntroScreen && !isArenaIntroScreen) ||
    isTutorWelcomeScreen ||
    screen?.type === "situation_brief" ||
    screen?.type === "situation_brief_2";
  const hideFooter = uiTestMode ? false : hideFooterForScreen;
  /** Call UI docks above ActionBar; mentor debrief owns its composer clearance. */
  const flushMainPad: boolean | "none" =
    isModuleAssessmentReportScreen
      ? "none"
      : isTutorWelcomeScreen ||
          (isIntroScreen && !isArenaIntroScreen) ||
          (!(uiTestMode || mockAssessmentPreview) && isModuleAssessmentScreen) ||
          (!(uiTestMode || mockPracticePreview) && isModulePracticeCallScreen)
        ? true
        : false;
  /** Mic allow / live call: keep Back (wired to hangUp abort), hide Continue. */
  const assessmentLive =
    isModuleAssessmentScreen &&
    (assessmentUiPhase === "mic" || assessmentUiPhase === "session");
  const practiceLive =
    isModulePracticeCallScreen &&
    (practiceUiPhase === "mic" || practiceUiPhase === "session");
  const voiceCallLive = assessmentLive || practiceLive;
  const showContinue =
    (uiTestMode || !(isModuleAssessmentScreen || isModulePracticeCallScreen) || !voiceCallLive) &&
    !postReadGate &&
    // Pre-assessment: no footer Continue until every question is answered correctly.
    !((isKnowledgeCheckScreen || isPreAssessmentQuiz) && !stepComplete);
  const continueLabel = uiTestMode
    ? "Skip"
    : isCompleteScreen
      ? practiceOk
        ? moduleCompleteLabel
        : "Rematch"
      : isModulePracticeCallScreen &&
          practiceUiPhase === "brief" &&
          !screenAlreadyCompleted
        ? mockPracticePreview
          ? "Continue (mock — no voice)"
          : "Start practice call"
        : isModuleAssessmentScreen &&
            assessmentUiPhase === "brief" &&
            !screenAlreadyCompleted
          ? mockAssessmentPreview
            ? "Continue (mock — no voice)"
            : "Start assessment call"
          : navContinueLabel ?? "Continue";

  useEffect(() => {
    if (!isModuleAssessmentScreen) {
      setAssessmentUiPhase("brief");
      assessmentStartCallRef.current = null;
      assessmentAbortRef.current = null;
    }
    if (!isModulePracticeCallScreen) {
      setPracticeUiPhase("brief");
      practiceStartCallRef.current = null;
      practiceAbortRef.current = null;
    }
  }, [isModuleAssessmentScreen, isModulePracticeCallScreen, currentIndex]);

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

  const advancePastCurrentScreen = useCallback(() => {
    const leaving = screens[currentIndex];
    const leavingId = leaving?.id?.trim();
    if (leavingId && isKeepAlivePracticeScreen(leaving)) {
      setLockedPracticeIds((prev) => (prev.includes(leavingId) ? prev : [...prev, leavingId]));
    }
    if (leavingId && onBlockComplete) {
      onBlockComplete(leavingId);
    }

    // Celebration screen → finish module only when practice score meets the bar.
    if (leaving?.type === "complete") {
      if (!practiceOk) {
        // Film Room rematch: re-read lessons, redo drills, rotate check questions.
        resetXpStats();
        setLockedPracticeIds([]);
        setKeepAlivePracticeIds([]);
        postReadClearedRef.current = new Set();
        setPostReadGate(null);
        setRematchNonce((n) => n + 1);
        setCurrentIndex(0);
        setStepComplete(false);
        return;
      }
      clearModuleFlowIndex(flow.moduleId);
      onCompleteModule();
      return;
    }

    const leavingReport = leaving?.type === "module_assessment_report";
    if (leavingReport) {
      clearAssessmentQueryParams(router);
    }
    if (currentIndex >= total - 1) {
      if (!practiceOk) {
        resetXpStats();
        setLockedPracticeIds([]);
        setKeepAlivePracticeIds([]);
        postReadClearedRef.current = new Set();
        setPostReadGate(null);
        setRematchNonce((n) => n + 1);
        setCurrentIndex(0);
        setStepComplete(false);
        return;
      }
      clearModuleFlowIndex(flow.moduleId);
      onCompleteModule();
      return;
    }

    if (isCoachReadScreen(leaving, flow)) {
      clearTutorNav();
    }

    const upcoming = screens[currentIndex + 1];
    if (upcoming && isCoachReadScreen(upcoming, flow)) {
      const raw =
        upcoming.payload &&
        typeof upcoming.payload === "object" &&
        !Array.isArray(upcoming.payload)
          ? (upcoming.payload as Record<string, unknown>)
          : null;
      const nextBeats = peekSpokenBeatsFromPayload(raw);
      if (nextBeats[0]) prefetchCoachBeat(nextBeats[0]);
      if (nextBeats[1]) prefetchCoachBeat(nextBeats[1]);
    }

    continueLockRef.current = true;
    setResumeReadAtLastPage(false);
    setCurrentIndex((i) => i + 1);
    setStepComplete(false);
    window.setTimeout(() => {
      continueLockRef.current = false;
    }, 280);
  }, [
    currentIndex,
    total,
    onCompleteModule,
    onBlockComplete,
    screens,
    flow,
    router,
    clearTutorNav,
    practiceOk,
    resetXpStats,
  ]);

  const handleContinue = useCallback(() => {
    if (continueLockRef.current) return;
    if (postReadGate) return;

    // Tutor-read shell: paginate sections inside the current block first.
    const tutorContinue = tutorNavRef.current?.onContinue;
    if (tutorContinue) {
      const result = tutorContinue();
      if (result === "consumed") {
        setStepComplete(false);
        return;
      }
      // Leaving the tutor block — drop handlers so AnimatePresence exit
      // cleanup can't leave a stale "consumed" consumer on the next screen.
      tutorNavRef.current = null;
      setNavContinueLabel(null);
    }

    // Assessment briefing: start the call — unless this block was already completed
    // (back/revisit), or the call just finished (phase "complete" / URL done).
    if (
      screens[currentIndex]?.type === "module_assessment" &&
      !uiTestMode &&
      !mockAssessmentPreview
    ) {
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
      const liveSid = moduleAssessmentSessionId?.trim() || "";
      const persistedSid = getModuleAssessmentSessionId(flow.moduleId)?.trim() || "";
      const sid = liveSid || persistedSid;
      if (sid) {
        if (!liveSid) setModuleAssessmentSessionId(sid);
      } else if (assessmentUiPhase === "brief") {
        assessmentStartCallRef.current?.();
        return;
      }
    }

    if (
      screens[currentIndex]?.type === "module_practice_call" &&
      !uiTestMode &&
      !mockPracticePreview
    ) {
      const practiceId = screens[currentIndex]?.id?.trim();
      const practiceAlreadyDone = Boolean(
        practiceId && completedSet.has(practiceId),
      );
      if (practiceUiPhase === "mic" || practiceUiPhase === "session") {
        return;
      }
      if (practiceUiPhase === "brief" && !practiceAlreadyDone) {
        practiceStartCallRef.current?.();
        return;
      }
      if (practiceUiPhase === "complete" || practiceAlreadyDone) {
        advancePastCurrentScreen();
        return;
      }
    }

    const leaving = screens[currentIndex];
    if (
      !uiTestMode &&
      (leaving?.type === "knowledge_check" || leaving?.type === "quiz") &&
      !stepComplete
    ) {
      return;
    }
    const leavingId = leaving?.id?.trim() || "";

    // Feature 1: after last page of a read, gate Continue behind post-read check.
    // Skip once the read was completed (completedSet / localStorage) or passed
    // this visit — including when the learner navigates BACK then Continues again.
    if (
      leaving &&
      isReadScreenType(leaving.type) &&
      leavingId &&
      !isPostReadCheckAlreadySatisfied(leaving)
    ) {
      const payload = readPayloadOf(leaving);
      const { check, fromPlaceholder } = resolvePostReadCheck(payload);
      if (fromPlaceholder) {
        // Catalog dummy pack is the same after every read. Do not replay it.
        advancePastCurrentScreen();
        return;
      }
      setPostReadGate({
        screenId: leavingId,
        check,
        fromPlaceholder,
      });
      return;
    }

    advancePastCurrentScreen();
  }, [
    postReadGate,
    currentIndex,
    screens,
    flow,
    uiTestMode,
    mockAssessmentPreview,
    mockPracticePreview,
    assessmentUiPhase,
    practiceUiPhase,
    moduleAssessmentSessionId,
    advancePastCurrentScreen,
    isPostReadCheckAlreadySatisfied,
    stepComplete,
    completedSet,
  ]);

  const handlePostReadPassed = useCallback(() => {
    const gate = postReadGate;
    if (!gate) return;
    const leaving = screens[currentIndex];
    const parent = parentBlockIdOfScreen(leaving)?.trim() || "";
    postReadClearedRef.current.add(gate.screenId);
    if (parent) postReadClearedRef.current.add(parent);
    setPostReadGate(null);
    advancePastCurrentScreen();
  }, [postReadGate, advancePastCurrentScreen, screens, currentIndex]);

  const handleStepBack = useCallback(() => {
    // Never keep a post-read modal open across back navigation.
    if (postReadGate) setPostReadGate(null);

    // Tutor-read shell: step back through sections before leaving the block.
    const tutorBack = tutorNavRef.current?.onBack;
    if (tutorBack) {
      const result = tutorBack();
      if (result === "consumed") return;
      tutorNavRef.current = null;
    }
    // Live assessment: hang up + return to briefing — do not change flow index
    // (that unmounts the voice surface with disconnect-only and orphans the session).
    if (
      screens[currentIndex]?.type === "module_assessment" &&
      (assessmentUiPhase === "mic" || assessmentUiPhase === "session")
    ) {
      assessmentAbortRef.current?.();
      return;
    }
    if (
      screens[currentIndex]?.type === "module_practice_call" &&
      (practiceUiPhase === "mic" || practiceUiPhase === "session")
    ) {
      practiceAbortRef.current?.();
      return;
    }
    if (currentIndex <= 0) return;

    if (isCoachReadScreen(screens[currentIndex], flow)) {
      clearTutorNav();
    }

    setResumeReadAtLastPage(true);
    setCurrentIndex((i) => i - 1);
    setStepComplete(false);
  }, [currentIndex, screens, assessmentUiPhase, practiceUiPhase, flow, clearTutorNav, postReadGate]);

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
    <LessonTopBarTimerProvider>
    <LessonShell
      progressPercent={topProgressPct}
      headerTitle={topTitle}
      currentIndex={currentIndex}
      totalScreens={total}
      screenTitle={screenTitle}
      moduleId={flow.moduleId}
      onBack={onBack}
      onContinue={handleContinue}
      onStepBack={
        voiceCallLive || currentIndex > 0 ? handleStepBack : undefined
      }
      continueDisabled={!canContinue}
      continueLabel={continueLabel}
      showBackButton={voiceCallLive || currentIndex > 0}
      hideFooter={hideFooter}
      flushMainPad={flushMainPad}
      showContinue={showContinue}
      footerClassName={
        isModuleAssessmentReportScreen
          ? "border-t-0 shadow-none bg-[color:var(--bg)]"
          : undefined
      }
      minimalHeader={minimalHeader}
      hideHeader={
        (isIntroScreen && !isArenaIntroScreen) || isTutorWelcomeScreen
      }
      backLabel={backLabel}
    >
      <LessonCoachFrame
        enabled={
          coachEnabled &&
          !isIntroScreen &&
          !isTutorWelcomeScreen &&
          !isCompleteScreen &&
          !isModuleAssessmentScreen &&
          !isModulePracticeCallScreen &&
          !isModuleAssessmentReportScreen &&
          !isArenaScreen
        }
        moduleId={flow.moduleId}
      >
      <div
        className={
          isReadScreen && !isKeepAlivePracticeScreen(screen)
            ? "w-full flex flex-col"
            : "w-full min-h-0 flex flex-col flex-1"
        }
      >
        {mountedPracticeScreens.map((practiceScreen) => {
          const active = practiceScreen.id === screen?.id;
          const locked = lockedPracticeIds.includes(practiceScreen.id.trim());
          return (
            <div
              key={practiceScreen.id}
              hidden={!active}
              className={cn(
                active ? "w-full min-h-0 flex flex-col flex-1 min-w-0" : "hidden",
                locked && "pointer-events-none",
              )}
              {...(!active ? { inert: true } : {})}
            >
              <ScreenContent
                key={`${practiceScreen.id}::rematch-${rematchNonce}`}
                screen={practiceScreen}
                onStepComplete={handleStepComplete}
                onWrong={handleWrong}
                onCorrect={handleCorrect}
                preview={
                  (mockAssessmentPreview &&
                    (practiceScreen.type === "module_assessment" ||
                      practiceScreen.type === "module_assessment_report")) ||
                  (mockPracticePreview && practiceScreen.type === "module_practice_call")
                }
                moduleId={flow.moduleId}
                courseId={flow.courseId}
                onLessonContentGenerated={onLessonContentGenerated}
                onRegisterTutorNav={active ? registerTutorNav : undefined}
                resumeReadAtLastPage={false}
                reviewLocked={locked}
                rematchNonce={rematchNonce}
                moduleAssessmentSessionId={moduleAssessmentSessionId}
                onModuleAssessmentCallFinished={handleAssessmentCallFinished}
                onRegisterAssessmentStartCall={registerAssessmentStartCall}
                onRegisterAssessmentAbort={registerAssessmentAbort}
                onAssessmentUiPhaseChange={setAssessmentUiPhase}
                onPracticeCallFinished={handlePracticeCallFinished}
                onRegisterPracticeStartCall={registerPracticeStartCall}
                onRegisterPracticeAbort={registerPracticeAbort}
                onPracticeUiPhaseChange={setPracticeUiPhase}
                onBack={onBack}
                backLabel={backLabel ?? "Back to course"}
                moduleTitle={progressSource?.module.title ?? null}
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
            </div>
          );
        })}
      {!isKeepAlivePracticeScreen(screen) ? (
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={screen?.id ?? currentIndex}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className={
            isReadScreen
              ? "w-full flex flex-col"
              : isIntroScreen
                ? "w-full min-h-0 flex flex-col flex-1"
                : screen?.type === "arena_mentor" ||
                    isModuleAssessmentScreen ||
                    isModulePracticeCallScreen ||
                    isModuleAssessmentReportScreen
                  ? "w-full min-h-0 flex flex-col flex-1"
                  : "w-full min-h-0 flex flex-col flex-1"
          }
        >
          <div
            className={
              isReadScreen
                ? "w-full flex flex-col min-w-0"
                : screen?.type === "arena_mentor" ||
                    isModuleAssessmentScreen ||
                    isModulePracticeCallScreen ||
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
                key={`${screen.id}::rematch-${rematchNonce}`}
                screen={screen}
                onStepComplete={handleStepComplete}
                onWrong={handleWrong}
                onCorrect={handleCorrect}
                preview={
                  (mockAssessmentPreview &&
                    (screen.type === "module_assessment" ||
                      screen.type === "module_assessment_report")) ||
                  (mockPracticePreview && screen.type === "module_practice_call")
                }
                onEnterBuilding={isIntroScreen ? handleContinue : undefined}
                onContinue={
                  isCompleteScreen ||
                  isModuleAssessmentScreen ||
                  isModulePracticeCallScreen ||
                  isModuleAssessmentReportScreen ||
                  isTutorWelcomeScreen ||
                  screen?.type === "situation_brief" ||
                  screen?.type === "situation_brief_2"
                    ? handleContinue
                    : undefined
                }
                moduleId={flow.moduleId}
                courseId={flow.courseId}
                onLessonContentGenerated={onLessonContentGenerated}
                onRegisterTutorNav={registerTutorNav}
                resumeReadAtLastPage={resumeReadAtLastPage}
                rematchNonce={rematchNonce}
                moduleAssessmentSessionId={moduleAssessmentSessionId}
                onModuleAssessmentCallFinished={handleAssessmentCallFinished}
                onRegisterAssessmentStartCall={registerAssessmentStartCall}
                onRegisterAssessmentAbort={registerAssessmentAbort}
                onAssessmentUiPhaseChange={setAssessmentUiPhase}
                onPracticeCallFinished={handlePracticeCallFinished}
                onRegisterPracticeStartCall={registerPracticeStartCall}
                onRegisterPracticeAbort={registerPracticeAbort}
                onPracticeUiPhaseChange={setPracticeUiPhase}
                onBack={onBack}
                backLabel={backLabel ?? "Back to course"}
                moduleTitle={progressSource?.module.title ?? null}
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
      ) : null}
      </div>
      </LessonCoachFrame>
      {postReadGate ? (
        <PostReadCheckPopup
          key={`${postReadGate.screenId}::rematch-${rematchNonce}`}
          open
          session={postReadGate.check}
          fromPlaceholder={postReadGate.fromPlaceholder}
          moduleId={flow.moduleId}
          onPassed={handlePostReadPassed}
          attemptSeed={rematchNonce}
        />
      ) : null}
    </LessonShell>
    </LessonTopBarTimerProvider>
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
  if (screen.type === "knowledge_check") return "Knowledge check";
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
  if (screen.type === "checkpoint_fill_blank") return "Checkpoint · Fill in the blank";
  if (screen.type === "checkpoint_predict_reveal") return "Checkpoint · Predict then reveal";
  if (screen.type === "checkpoint_traffic_light") return "Checkpoint · Traffic light";
  if (screen.type === "checkpoint_tune_the_line") return "Checkpoint · Tune the line";
  if (screen.type === "checkpoint_build_response") return "Checkpoint · Build the response";
  if (screen.type === "checkpoint_circle_category") return "Checkpoint · Circle the category";
  if (screen.type === "checkpoint_rank_priority") return "Checkpoint · Rank by priority";
  if (screen.type === "checkpoint_mcq") return "Checkpoint · Multiple choice";
  if (screen.type === "checkpoint_true_false") return "Checkpoint · True or false";
  if (screen.type === "checkpoint_type_answer") return "Checkpoint · Type the answer";
  if ("payload" in screen && screen.payload && typeof screen.payload === "object" && "title" in screen.payload) {
    return (screen.payload as { title?: string }).title;
  }
  return undefined;
}
