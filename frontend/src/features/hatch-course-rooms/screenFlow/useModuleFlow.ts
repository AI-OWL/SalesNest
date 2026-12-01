/**
 * Builds the screen flow for a module.
 * Uses mock flows for demo modules (mod-product, mod-icp, etc.); otherwise uses module.blocks from API.
 */
import { useMemo } from "react";
import type { Module } from "../types";
import type {
  ModuleAssessmentReportScreen,
  ModuleAssessmentScreen,
  ModuleFlowConfig,
  QuizQuestionPayload,
  QuizScreen,
  Screen,
  TutorWelcomeScreen,
} from "./screenFlowTypes";
import { getFlowForModule } from "./screenFlowMockData";
import { expandReadBlocksIntoLessons } from "./expandReadLessons";

function isPracticeActivity(type: string): boolean {
  return type.startsWith("activity_");
}

/**
 * Briefing + LiveKit supervised slot before certification.
 * Excluded from trailing quiz/activity window so intro + practice_call do not double-count.
 */
function isPracticeIntroType(type: string): boolean {
  return type.endsWith("_practice_intro") || type === "module_practice_call";
}

function isTrailingPracticeType(type: string): boolean {
  // Backend: knowledge_check (Feature 2) | quiz / inline_quiz (legacy) | activity_*.
  // FE adapter remaps inline_quiz → quiz before screens reach this helper.
  return type === "knowledge_check" || type === "quiz" || isPracticeActivity(type);
}

/** Contiguous practice screens immediately before module_assessment. */
function trailingPracticeBeforeAssessment(screens: Screen[]): Screen[] {
  const assessIdx = screens.findIndex((s) => s.type === "module_assessment");
  if (assessIdx < 0) return [];
  const trail: Screen[] = [];
  for (let i = assessIdx - 1; i >= 0; i--) {
    const t = screens[i].type;
    if (t.startsWith("checkpoint_")) continue;
    if (isPracticeIntroType(t)) continue;
    if (isTrailingPracticeType(t)) {
      trail.push(screens[i]);
      continue;
    }
    break;
  }
  trail.reverse();
  return trail;
}

function hasTrailingPreAssessmentPractice(screens: Screen[]): boolean {
  const trail = trailingPracticeBeforeAssessment(screens);
  const knowledgeCount = trail.filter((s) => s.type === "knowledge_check").length;
  const quizCount = trail.filter((s) => s.type === "quiz").length;
  const activityCount = trail.filter((s) => isPracticeActivity(s.type)).length;
  return knowledgeCount >= 1 || quizCount >= 1 || activityCount >= 2;
}

function buildReviewQuizQuestions(moduleTitle: string): QuizQuestionPayload[] {
  const t = moduleTitle.trim() || "this module";
  return [
    {
      question: `A buyer asks a vague question about ${t}. What do you do first?`,
      options: [
        "Ask one clarifying question about their situation before you pitch",
        "List every feature you can remember",
        "Send a deck and wait",
        "Talk about your quota",
      ],
      correctIndex: 0,
      feedbackRight:
        "A clarifying question keeps the call on their situation. Feature dumps skip discovery and sound like a pitch.",
      feedbackWrong:
        "Lead with a clarifying question about their situation before you pitch.",
    },
    {
      question: `The prospect compares you to a competitor during ${t}. Best move?`,
      options: [
        "Ask what they liked and what was missing in the other option",
        "Attack the competitor by name",
        "Ignore it and continue your slide",
        "Offer a discount immediately",
      ],
      correctIndex: 0,
      feedbackRight:
        "Asking what they liked and what was missing uncovers the real gap. Attacking a competitor or discounting early skips that insight.",
      feedbackWrong:
        "Ask what they liked and what was missing before you respond.",
    },
    {
      question: `You explained ${t} and the buyer goes quiet. What next?`,
      options: [
        "Pause, then ask what landed and what still feels unclear",
        "Fill the silence with more product detail",
        "Ask if they can sign this week",
        "End the call to give them space",
      ],
      correctIndex: 0,
      feedbackRight:
        "A short pause plus a check-in lets them think and tell you what is stuck. More pitching or a close in that silence usually backfires.",
      feedbackWrong:
        "Pause, then ask what landed and what still feels unclear.",
    },
    {
      question: `Which line best applies ${t} in buyer language?`,
      options: [
        "Name their problem, the outcome you create, then ask if that matches",
        "Read the product spec sheet in order",
        "Say everyone in the industry uses you",
        "Ask them to guess what you do",
      ],
      correctIndex: 0,
      feedbackRight:
        "Problem, outcome, then a check question is speakable and buyer-centered. Specs and social proof without their context do not prove fit.",
      feedbackWrong:
        "Name their problem, the outcome you create, then ask if that matches.",
    },
    {
      question: `Before a live voice check on ${t}, what proves you are ready?`,
      options: [
        "You can explain the idea in your own words and handle light pushback",
        "You memorized a long script word for word",
        "You skipped practice because the call will be easy",
        "You only know internal jargon and feature names",
      ],
      correctIndex: 0,
      feedbackRight:
        "Own-words clarity plus light pushback is what the voice check measures. Scripts and jargon without buyer language usually fall apart live.",
      feedbackWrong:
        "Be ready to explain in your own words and handle light pushback.",
    },
  ];
}

/**
 * Older modules / hand-edited flows sometimes end with `module_assessment` then `complete` and omit the
 * `module_assessment_report` block (AI mentor debrief). The learner shell advances +1 after a call; without this screen the
 * user jumps straight to completion. Insert a minimal report screen when that gap is detected.
 */
export function ensureModuleAssessmentReportInFlow(screens: Screen[], moduleTitle: string): Screen[] {
  const out = [...screens];
  for (let i = 0; i < out.length; i++) {
    if (out[i].type !== "module_assessment") continue;
    const next = out[i + 1];
    if (next?.type === "module_assessment_report") continue;
    if (next && next.type !== "complete") continue;

    const a = out[i] as ModuleAssessmentScreen;
    const passing =
      typeof a.payload.passingScore === "number" && !Number.isNaN(a.payload.passingScore)
        ? a.payload.passingScore
        : 65;
    const title =
      typeof a.payload.moduleTitle === "string" && a.payload.moduleTitle.trim()
        ? a.payload.moduleTitle.trim()
        : moduleTitle;

    const report: ModuleAssessmentReportScreen = {
      type: "module_assessment_report",
      id: `${a.id}__flow_report`,
      payload: {
        moduleTitle: title,
        passingScore: passing,
        __parentBlockId: a.id,
      },
    };
    out.splice(i + 1, 0, report);
    i++;
  }
  return out;
}

/**
 * Immediately before the voice certification, learners need guided practice:
 * a Feature 2 ``knowledge_check`` session, a legacy 5-question quiz, **or**
 * two practice activities (`activity_*`). Mid-module quizzes do not count.
 *
 * When trailing practice is missing, this inserts an ephemeral review **quiz**
 * as a safe fallback (legacy path — does not invent a full checkpoint session
 * client-side). Backend new-module generation inserts ``knowledge_check``.
 */
export function ensurePreAssessmentPracticeInFlow(
  screens: Screen[],
  moduleTitle: string,
): Screen[] {
  const assessIdx = screens.findIndex((s) => s.type === "module_assessment");
  if (assessIdx < 0) return screens;
  if (hasTrailingPreAssessmentPractice(screens)) return screens;

  const questions = buildReviewQuizQuestions(moduleTitle);
  const first = questions[0]!;
  const quiz: QuizScreen = {
    type: "quiz",
    id: `${screens[assessIdx].id}__pre_assessment_quiz`,
    payload: {
      question: first.question,
      options: first.options,
      correctIndex: first.correctIndex,
      feedbackRight: first.feedbackRight,
      feedbackWrong: first.feedbackWrong,
      questions,
    },
  };

  const out = [...screens];
  out.splice(assessIdx, 0, quiz);
  return out;
}

/**
 * After the module overview intro, insert a teacher-style coach welcome.
 * First course module: meet-the-coach intro. Later modules: short module handoff.
 */
export function isFirstCourseModule(orderIndex: number | null | undefined): boolean {
  if (orderIndex == null || !Number.isFinite(orderIndex)) return false;
  return orderIndex <= 1;
}

export function ensureTutorWelcomeInFlow(
  screens: Screen[],
  moduleTitle: string,
  options?: { isFirstModule?: boolean },
): Screen[] {
  if (screens.some((s) => s.type === "tutor_welcome")) return screens;
  const introIdx = screens.findIndex((s) => s.type === "intro");
  if (introIdx < 0) return screens;

  const welcome: TutorWelcomeScreen = {
    type: "tutor_welcome",
    id: `${screens[introIdx].id}__tutor_welcome`,
    payload: {
      moduleTitle: moduleTitle.trim() || "this module",
      isFirstModule: Boolean(options?.isFirstModule),
      __parentBlockId: screens[introIdx].id,
    },
  };
  const out = [...screens];
  out.splice(introIdx + 1, 0, welcome);
  return out;
}

function finalizeModuleScreens(
  screens: Screen[],
  moduleTitle: string,
  isFirstModule: boolean,
): Screen[] {
  return expandReadBlocksIntoLessons(
    ensureTutorWelcomeInFlow(
      ensurePreAssessmentPracticeInFlow(
        ensureModuleAssessmentReportInFlow(screens, moduleTitle),
        moduleTitle,
      ),
      moduleTitle,
      { isFirstModule },
    ),
  );
}

export function useModuleFlow(
  module: Module,
  options?: { courseTitle?: string | null; courseId?: string | null },
): ModuleFlowConfig {
  const courseTitle = options?.courseTitle ?? null;
  const courseId = options?.courseId ?? null;

  return useMemo(() => {
    const mockFlow = getFlowForModule(module.id);
    if (mockFlow) {
      return {
        ...mockFlow,
        moduleOrderIndex: module.orderIndex ?? mockFlow.moduleOrderIndex,
        courseTitle: courseTitle ?? mockFlow.courseTitle,
        courseId: courseId ?? mockFlow.courseId,
        screens: finalizeModuleScreens(
          mockFlow.screens,
          module.title,
          isFirstCourseModule(module.orderIndex ?? mockFlow.moduleOrderIndex),
        ),
      };
    }
    return {
      moduleId: module.id,
      moduleOrderIndex: module.orderIndex,
      courseTitle: courseTitle ?? undefined,
      courseId: courseId ?? undefined,
      screens: finalizeModuleScreens(
        module.blocks,
        module.title,
        isFirstCourseModule(module.orderIndex),
      ),
    };
  }, [
    module.id,
    module.title,
    module.orderIndex,
    module.blocks,
    courseTitle,
    courseId,
  ]);
}
