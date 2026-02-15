'use client';

import { useMemo } from 'react';
import { PipelineDashboard } from '@/features/hatch-pipeline';
import { getSkillProgress } from '@/features/hatch-course-rooms';
import { mockCourseSalesFundamentals } from '@/features/hatch-course-rooms/mockData';

/**
 * 3-column Pipeline view: Active Missions (left), Sales Pipeline map with buildings (center),
 * RPG Skill Tree (right). ConnectionPath links active building to next locked node.
 * Clicking a building opens a glassmorphism modal with blocks.
 */
export default function PipelinePage() {
  const skills = useMemo(
    () => getSkillProgress(mockCourseSalesFundamentals, mockCourseSalesFundamentals.id),
    []
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-2" style={{ color: 'hsl(var(--hatch-node-text-dark))' }}>
        Sales Pipeline
      </h1>
      <p className="text-sm opacity-80 mb-8" style={{ color: 'hsl(var(--hatch-node-text-dark))' }}>
        Click a building to open its blocks. The path links to the next skill to unlock.
      </p>
      <PipelineDashboard skills={skills} />
    </div>
  );
}
