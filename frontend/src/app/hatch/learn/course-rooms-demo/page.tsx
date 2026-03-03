"use client";

import { useState, useCallback, useLayoutEffect } from "react";
import { useHatchLearnTheme } from "@/app/hatch/learn/HatchLearnThemeContext";
import {
  CourseRoomsOverview,
  ModuleRoom,
  clearCourseProgress,
  getCourse,
} from "@/features/hatch-course-rooms";
import type { Module } from "@/features/hatch-course-rooms/types";

const SKILL_TREE_ID = "skill-tree";
const DEMO_SESSION_KEY = "hatch-course-rooms-demo-initialized";
const DEMO_COURSE_ID = "course-sales-fundamentals";

/**
 * Demo page for the Course → Module Rooms → Blocks UI.
 * Understanding Product module uses 5-phase flow; other modules use linear block flow.
 */
export default function CourseRoomsDemoPage() {
  const { darkMode } = useHatchLearnTheme();
  const [selectedModule, setSelectedModule] = useState<Module | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [justCompletedModuleId, setJustCompletedModuleId] = useState<
    string | null
  >(null);

  const currentCourse = getCourse(DEMO_COURSE_ID);

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    if (!sessionStorage.getItem(DEMO_SESSION_KEY)) {
      clearCourseProgress(
        currentCourse.id,
        currentCourse.modules.map((m) => m.id),
      );
      sessionStorage.setItem(DEMO_SESSION_KEY, "1");
      setResetKey((k) => k + 1);
    }
  }, [currentCourse.id, currentCourse.modules]);

  const scrollToSkillTree = useCallback(() => {
    setSelectedModule(null);
    requestAnimationFrame(() => {
      const el = document.getElementById(SKILL_TREE_ID);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  const handleResetProgress = useCallback(() => {
    clearCourseProgress(
      currentCourse.id,
      currentCourse.modules.map((m) => m.id),
    );
    setSelectedModule(null);
    setJustCompletedModuleId(null);
    setResetKey((k) => k + 1);
  }, [currentCourse]);

  const handleCompleteModule = useCallback(
    (completedModuleId: string) => {
      setJustCompletedModuleId(completedModuleId);
      const idx = currentCourse.modules.findIndex(
        (m) => m.id === completedModuleId,
      );
      const nextModule = idx >= 0 ? currentCourse.modules[idx + 1] : null;
      setSelectedModule(nextModule ?? null);
    },
    [currentCourse.modules],
  );

  if (selectedModule) {
    return (
      <ModuleRoom
        courseId={currentCourse.id}
        module={selectedModule}
        onBack={() => setSelectedModule(null)}
        onViewSkillTree={scrollToSkillTree}
        onCompleteModule={handleCompleteModule}
        usePhaseFlow={selectedModule.id === "mod-product"}
      />
    );
  }

  return (
    <div className="relative">
      <CourseRoomsOverview
        key={`${currentCourse.id}-${resetKey}`}
        course={currentCourse}
        skillTreeRefId={SKILL_TREE_ID}
        justCompletedModuleId={justCompletedModuleId}
        onClearJustCompleted={() => setJustCompletedModuleId(null)}
        headerAction={
          <button
            type="button"
            onClick={handleResetProgress}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
              darkMode
                ? "border-border bg-card text-card-foreground hover:bg-muted"
                : "border-primary/50 bg-card text-foreground hover:bg-muted"
            }`}
          >
            Reset progress
          </button>
        }
        onEnterModule={(moduleId) => {
          const mod = currentCourse.modules.find((m) => m.id === moduleId);
          if (mod) setSelectedModule(mod);
        }}
      />
    </div>
  );
}
