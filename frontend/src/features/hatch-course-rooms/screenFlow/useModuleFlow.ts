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
  Screen,
  TutorWelcomeScreen,
} from "./screenFlowTypes";
import { getFlowForModule } from "./screenFlowMockData";
import { expandReadBlocksIntoLessons } from "./expandReadLessons";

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
      ensureModuleAssessmentReportInFlow(screens, moduleTitle),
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
