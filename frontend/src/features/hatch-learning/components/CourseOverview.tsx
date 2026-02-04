'use client';

import { motion } from 'framer-motion';
import type { Enrollment } from '@/features/hatch-learning/api';
import { ModuleProgressBar } from './ModuleProgressBar';
import { ModuleCard } from './ModuleCard';

interface CourseOverviewProps {
  enrollment: Enrollment;
  onModuleClick: (moduleId: string) => void;
}

export function CourseOverview({
  enrollment,
  onModuleClick,
}: CourseOverviewProps) {
  const sortedModules = [...enrollment.modules].sort(
    (a, b) => a.order_index - b.order_index,
  );

  // Determine current module index: first non-completed module
  const currentModuleIndex = sortedModules.findIndex(
    (m) => m.progress_status !== 'completed',
  );

  return (
    <div className="flex flex-col gap-8 w-full max-w-3xl mx-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex flex-col items-center text-center gap-4"
      >
        <h1 className="text-3xl font-bold text-foreground">
          {enrollment.course_title}
        </h1>
        {enrollment.course_description && (
          <p className="text-muted-foreground max-w-lg">
            {enrollment.course_description}
          </p>
        )}

        {/* Progress percentage */}
        <div className="text-5xl font-bold text-primary mt-2">
          {enrollment.progress_percent}%
        </div>

        <ModuleProgressBar
          completedModules={enrollment.completed_modules}
          totalModules={enrollment.total_modules}
          progressPercent={enrollment.progress_percent}
        />
      </motion.div>

      {/* Module list */}
      <div className="flex flex-col gap-3">
        {sortedModules.map((module, index) => {
          const isCurrent = index === currentModuleIndex;
          // A module is locked if it comes after the current module
          const isLocked =
            currentModuleIndex !== -1 && index > currentModuleIndex;

          return (
            <motion.div
              key={module.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: index * 0.05 }}
            >
              <ModuleCard
                module={module}
                isCurrent={isCurrent}
                isLocked={isLocked}
                onClick={() => onModuleClick(module.id)}
              />
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
