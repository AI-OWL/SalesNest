"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useHatchLearnTheme } from "@/app/(shell)/(workspace)/hatch/learn/HatchLearnThemeContext";
import { useHatchCourseRoomsStore } from "@/store/hatchCourseRoomsStore";
import { getCompletedBlocks, setBlockCompleted, setCallStatus } from "../progressStorage";
import type { Module } from "../types";
import { useModuleFlow, ScreenFlowRenderer } from "../screenFlow";
import {
  isLastReadLessonPart,
  parseReadLessonPartId,
} from "../screenFlow/expandReadLessons";
import { ArenaFlow } from "./ArenaFlow";
import { ApplyModulePracticeGate } from "./ApplyModulePracticeGate";
import { formatModuleHeaderTitle } from "../screenFlow/lessonTopBarProgress";

function isArenaModule(module: Module): boolean {
  return module.archetype === "arena" || (Array.isArray(module.block_flow) && module.block_flow[0] === "arena_intro");
}

export interface ModuleRoomProps {
  courseId: string;
  module: Module;
  onBack: () => void;
  onCompleteModule?: (completedModuleId: string) => void | Promise<void>;
  /** Refresh module detail from the server (e.g. after recording practice progress). */
  onRefreshModule?: () => Promise<void>;
  /** Jump to a specific lesson block (from library lesson preview). */
  initialBlockId?: string | null;
  /** Top bar back label (library admin preview). */
  backLabel?: string;
  /**
   * When true, complete-screen CTA is "Next module".
   * When false, "Finish course". When omitted, inferred from course modules in the store.
   */
  hasNextModule?: boolean;
  /** Library admin review: show fallback warnings on checkpoints / activities. */
  contentReviewMode?: boolean;
  /** Library learner preview: render learner overview and lesson chrome (not admin intro). */
  forceLearnerUi?: boolean;
  /** Review as learner: do not treat localStorage block completion as done (voice must run). */
  ignoreLocalProgress?: boolean;
}

export function ModuleRoom({
  courseId,
  module,
  onBack,
  onCompleteModule,
  onRefreshModule,
  initialBlockId = null,
  backLabel,
  hasNextModule: hasNextModuleProp,
  contentReviewMode = false,
  forceLearnerUi = false,
  ignoreLocalProgress = false,
}: ModuleRoomProps) {
  const { setHideNav } = useHatchLearnTheme();
  const completeBlock = useHatchCourseRoomsStore((s) => s.completeBlock);
  const course = useHatchCourseRoomsStore((s) => s.course);
  const [showPracticeGate, setShowPracticeGate] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  /** Bumps when lesson-part ids are marked complete locally (expanded reads). */
  const [localCompletionTick, setLocalCompletionTick] = useState(0);

  const flow = useModuleFlow(module, {
    courseTitle: course?.title,
    courseId,
  });

  const moduleOrder = useMemo(() => {
    const mods = course?.modules ?? [];
    const idx = mods.findIndex((m) => m.id === module.id);
    return idx >= 0 ? idx + 1 : null;
  }, [course?.modules, module.id]);

  const headerTitle = useMemo(
    () => formatModuleHeaderTitle(module.title, moduleOrder),
    [module.title, moduleOrder],
  );

  const moduleCompleteLabel = useMemo(() => {
    if (typeof hasNextModuleProp === "boolean") {
      return hasNextModuleProp ? "Next module" : "Finish course";
    }
    const modules = course?.modules ?? [];
    const idx = modules.findIndex((m) => m.id === module.id);
    if (idx < 0) return "Next module";
    return idx < modules.length - 1 ? "Next module" : "Finish course";
  }, [hasNextModuleProp, course?.modules, module.id]);

  const completedBlockIds = useMemo(() => {
    const merged = new Set<string>([...(module.blocksCompleted ?? [])]);
    if (!ignoreLocalProgress) {
      for (const id of getCompletedBlocks(courseId, module.id)) merged.add(id);
    }
    if ((module.progressStatus ?? "").toLowerCase() === "completed") {
      for (const block of module.blocks) {
        const id = block.id?.trim();
        if (id) merged.add(id);
      }
    }
    return Array.from(merged);
    // localCompletionTick: re-read localStorage after expanded read parts complete
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
  }, [
    courseId,
    module.blocks,
    module.blocksCompleted,
    module.id,
    module.progressStatus,
    localCompletionTick,
    ignoreLocalProgress,
  ]);

  const handleBlockComplete = useCallback(
    (blockId: string) => {
      const id = blockId?.trim();
      if (!id) return;

      // Always persist locally + bump so completedBlockIds re-reads localStorage.
      // enrollment `module.blocksCompleted` can lag the rooms store optimistic update.
      setBlockCompleted(courseId, module.id, id, true);
      setLocalCompletionTick((n) => n + 1);

      const parsed = parseReadLessonPartId(id);
      if (!parsed) {
        void completeBlock(id);
        return;
      }

      // Expanded read lessons: track each part locally; API-complete the parent once.
      const screen = flow.screens.find((s) => s.id === id);
      if (isLastReadLessonPart(screen)) {
        void completeBlock(parsed.parentId);
      }
    },
    [completeBlock, courseId, flow.screens, module.id],
  );

  useEffect(() => {
    setHideNav(true);
    return () => setHideNav(false);
  }, [setHideNav]);

  const needsPractice =
    // Temporarily disabled — skip "Apply what you learned" modal.
    false &&
    module.endOfModulePractice?.enabled === true &&
    !module.modulePracticeProgress?.passed;

  const advanceAfterComplete = useCallback(async () => {
    if (advancing) return;
    setAdvancing(true);
    try {
      if (onCompleteModule) {
        await onCompleteModule(module.id);
        setCallStatus(courseId, module.id, "success");
      } else {
        setCallStatus(courseId, module.id, "success");
        onBack();
      }
    } finally {
      setAdvancing(false);
    }
  }, [advancing, courseId, module.id, onBack, onCompleteModule]);

  const afterLearningContentDone = () => {
    if (needsPractice) {
      setShowPracticeGate(true);
    } else {
      void advanceAfterComplete();
    }
  };

  const handlePracticePassed = async () => {
    setShowPracticeGate(false);
    if (onRefreshModule) {
      await onRefreshModule();
    }
    await advanceAfterComplete();
  };

  const practiceGate =
    showPracticeGate && module.endOfModulePractice ? (
      <div className="fixed inset-0 z-[360] flex items-center justify-center overflow-y-auto p-4 sn-modal-blur-backdrop">
        <ApplyModulePracticeGate
          moduleId={module.id}
          moduleTitle={module.title}
          config={module.endOfModulePractice}
          progress={module.modulePracticeProgress}
          onAfterAttempt={onRefreshModule}
          onPassed={handlePracticePassed}
          onSkip={() => {
            setShowPracticeGate(false);
            onBack();
          }}
        />
      </div>
    ) : null;

  if (isArenaModule(module)) {
    return (
      <>
        <ArenaFlow
          moduleId={module.id}
          moduleTitle={module.title}
          onBack={onBack}
          onCompleteModule={afterLearningContentDone}
        />
        {practiceGate}
      </>
    );
  }

  return (
    <>
      <ScreenFlowRenderer
        key={initialBlockId ? `${module.id}-${initialBlockId}` : module.id}
        flow={flow}
        onBack={onBack}
        onCompleteModule={afterLearningContentDone}
        onBlockComplete={handleBlockComplete}
        initialBlockId={initialBlockId}
        backLabel={backLabel}
        onLessonContentGenerated={onRefreshModule}
        completedBlockIds={completedBlockIds}
        moduleCompleteLabel={moduleCompleteLabel}
        headerTitle={headerTitle}
        progressSource={{ courseId, course, module }}
        moduleIndex={moduleOrder}
        totalModules={course?.modules?.length ?? null}
        contentReviewMode={contentReviewMode}
        forceLearnerUi={forceLearnerUi}
      />
      {practiceGate}
    </>
  );
}
