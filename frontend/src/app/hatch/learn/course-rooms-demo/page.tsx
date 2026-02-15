'use client';

import { useState, useCallback, useLayoutEffect } from 'react';
import { useHatchLearnTheme } from '@/app/hatch/learn/HatchLearnThemeContext';
import { CourseRoomsOverview, ModuleRoom, clearCourseProgress } from '@/features/hatch-course-rooms';
import { mockCourseSalesFundamentals } from '@/features/hatch-course-rooms/mockData';
import type { Module } from '@/features/hatch-course-rooms/types';

const SKILL_TREE_ID = 'skill-tree';
const DEMO_SESSION_KEY = 'hatch-course-rooms-demo-initialized';

/**
 * Demo page for the Course → Module Rooms → Blocks UI.
 * Uses mock data; single course (Sales Fundamentals). "Reset progress" clears progress.
 */
export default function CourseRoomsDemoPage() {
  const { darkMode } = useHatchLearnTheme();
  const [selectedModule, setSelectedModule] = useState<Module | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [justCompletedModuleId, setJustCompletedModuleId] = useState<string | null>(null);

  const currentCourse = mockCourseSalesFundamentals;

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    if (!sessionStorage.getItem(DEMO_SESSION_KEY)) {
      clearCourseProgress(currentCourse.id, currentCourse.modules.map((m) => m.id));
      sessionStorage.setItem(DEMO_SESSION_KEY, '1');
      setResetKey((k) => k + 1);
    }
  }, [currentCourse.id, currentCourse.modules]);

  const scrollToSkillTree = useCallback(() => {
    setSelectedModule(null);
    requestAnimationFrame(() => {
      const el = document.getElementById(SKILL_TREE_ID);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const handleResetProgress = useCallback(() => {
    clearCourseProgress(currentCourse.id, currentCourse.modules.map((m) => m.id));
    setSelectedModule(null);
    setJustCompletedModuleId(null);
    setResetKey((k) => k + 1);
  }, [currentCourse]);

  const handleCompleteModule = useCallback(() => {
    if (selectedModule) setJustCompletedModuleId(selectedModule.id);
    setSelectedModule(null);
  }, [selectedModule]);

  if (selectedModule) {
    return (
      <ModuleRoom
        courseId={currentCourse.id}
        module={selectedModule}
        onBack={() => setSelectedModule(null)}
        onViewSkillTree={scrollToSkillTree}
        onCompleteModule={handleCompleteModule}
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
                ? 'border-violet-500/40 bg-hatch-card-dark text-slate-200 hover:bg-violet-500/20'
                : 'border-[hsl(var(--hatch-primary)/0.5)] bg-white text-slate-700 hover:bg-slate-50'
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
