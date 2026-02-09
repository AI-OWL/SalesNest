'use client';

import { useState, useCallback, useLayoutEffect } from 'react';
import { useHatchLearnTheme } from '@/app/hatch/learn/HatchLearnThemeContext';
import { CourseRoomsOverview, ModuleRoom, clearCourseProgress } from '@/features/hatch-course-rooms';
import { mockCourse } from '@/features/hatch-course-rooms/mockData';
import type { Module } from '@/features/hatch-course-rooms/types';

const SKILL_TREE_ID = 'skill-tree';
const DEMO_SESSION_KEY = 'hatch-course-rooms-demo-initialized';

/**
 * Demo page for the Course → Module Rooms → Blocks UI.
 * Uses mock data; no backend. Clears stored progress on first load in this session so no module
 * appears completed until you complete it. "Reset progress" clears again for testing unlock flow.
 */
export default function CourseRoomsDemoPage() {
  const { darkMode } = useHatchLearnTheme();
  const [selectedModule, setSelectedModule] = useState<Module | null>(null);
  const [resetKey, setResetKey] = useState(0);
  /** Set when user completes a module and returns to buildings; used to show "Moving to next building". */
  const [justCompletedModuleId, setJustCompletedModuleId] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    if (!sessionStorage.getItem(DEMO_SESSION_KEY)) {
      clearCourseProgress(mockCourse.id, mockCourse.modules.map((m) => m.id));
      sessionStorage.setItem(DEMO_SESSION_KEY, '1');
      setResetKey((k) => k + 1);
    }
  }, []);

  const scrollToSkillTree = useCallback(() => {
    setSelectedModule(null);
    requestAnimationFrame(() => {
      const el = document.getElementById(SKILL_TREE_ID);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const handleResetProgress = useCallback(() => {
    clearCourseProgress(mockCourse.id, mockCourse.modules.map((m) => m.id));
    setSelectedModule(null);
    setJustCompletedModuleId(null);
    setResetKey((k) => k + 1);
  }, []);

  const handleCompleteModule = useCallback(() => {
    if (selectedModule) setJustCompletedModuleId(selectedModule.id);
    setSelectedModule(null);
  }, [selectedModule]);

  if (selectedModule) {
    return (
      <ModuleRoom
        courseId={mockCourse.id}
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
        key={resetKey}
        course={mockCourse}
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
          const module = mockCourse.modules.find((m) => m.id === moduleId);
          if (module) setSelectedModule(module);
        }}
      />
    </div>
  );
}
