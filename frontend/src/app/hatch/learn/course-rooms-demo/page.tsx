'use client';

import { useState, useRef, useCallback } from 'react';
import { CourseRoomsOverview, ModuleRoom } from '@/features/hatch-course-rooms';
import { mockCourse } from '@/features/hatch-course-rooms/mockData';
import type { Module } from '@/features/hatch-course-rooms/types';

const SKILL_TREE_ID = 'skill-tree';

/**
 * Demo page for the Course → Module Rooms → Blocks UI.
 * Uses mock data; no backend. Mount this in existing Hatch learn flow to test.
 */
export default function CourseRoomsDemoPage() {
  const [selectedModule, setSelectedModule] = useState<Module | null>(null);

  const scrollToSkillTree = useCallback(() => {
    setSelectedModule(null);
    requestAnimationFrame(() => {
      const el = document.getElementById(SKILL_TREE_ID);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  if (selectedModule) {
    const currentIndex = mockCourse.modules.findIndex((m) => m.id === selectedModule.id);
    const nextModule = currentIndex >= 0 && currentIndex < mockCourse.modules.length - 1
      ? mockCourse.modules[currentIndex + 1]
      : null;

    return (
      <ModuleRoom
        courseId={mockCourse.id}
        module={selectedModule}
        onBack={() => setSelectedModule(null)}
        onViewSkillTree={scrollToSkillTree}
        onCompleteModule={() => {
          if (nextModule) setSelectedModule(nextModule);
          else setSelectedModule(null);
        }}
      />
    );
  }

  return (
    <CourseRoomsOverview
      course={mockCourse}
      skillTreeRefId={SKILL_TREE_ID}
      onEnterModule={(moduleId) => {
        const module = mockCourse.modules.find((m) => m.id === moduleId);
        if (module) setSelectedModule(module);
      }}
    />
  );
}
