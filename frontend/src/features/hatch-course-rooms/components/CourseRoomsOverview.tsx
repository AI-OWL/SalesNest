'use client';

import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { ChevronRight, X, Target } from 'lucide-react';
import { useHatchLearnTheme } from '@/app/hatch/learn/HatchLearnThemeContext';
import { getCallStatus, getModuleProgress } from '../progressStorage';
import { getSkillProgress } from '../skills';
import { LearningPathView } from '@/features/hatch-course-rooms/components/LearningPathView';
import { SkillWeb } from './SkillWeb';
import { PipelineView } from './PipelineView';
import { DailyMissionsCard } from './DailyMissionsCard';
import type { Course } from '../types';

const LEARNING_PATH_STEP_ID_PREFIX = 'learning-path-step';

export interface CourseRoomsOverviewProps {
  course: Course;
  onEnterModule: (moduleId: string) => void;
  /** Optional: scroll target id (kept for compatibility; no sidebar in Training World). */
  skillTreeRefId?: string;
  /** Optional: action(s) to show in card header (e.g. Reset progress button). */
  headerAction?: React.ReactNode;
  /** When set, show "Moving to next building" banner and scroll to next step. */
  justCompletedModuleId?: string | null;
  /** Clear the just-completed state (e.g. after banner dismiss or timeout). */
  onClearJustCompleted?: () => void;
}


function getCourseProgressPercent(course: Course, courseId: string): number {
  if (course.modules.length === 0) return 0;
  const total = course.modules.reduce((acc, m) => {
    return acc + getModuleProgress(courseId, m.id, m.blocks.length);
  }, 0);
  return Math.round(total / course.modules.length);
}

const BANNER_AUTO_DISMISS_MS = 5000;

export function CourseRoomsOverview({
  course,
  onEnterModule,
  skillTreeRefId = 'skill-tree',
  headerAction,
  justCompletedModuleId,
  onClearJustCompleted,
}: CourseRoomsOverviewProps) {
  const { darkMode } = useHatchLearnTheme();
  const skillProgress = getSkillProgress(course, course.id);
  const completedModuleCount = course.modules.filter((m) => getCallStatus(course.id, m.id) === 'success').length;
  const courseProgressPercent = getCourseProgressPercent(course, course.id);

  const completedIndex = justCompletedModuleId
    ? course.modules.findIndex((m) => m.id === justCompletedModuleId)
    : -1;
  const nextStepIndex = completedIndex >= 0 && completedIndex < course.modules.length - 1 ? completedIndex + 1 : -1;

  useEffect(() => {
    if (!justCompletedModuleId || nextStepIndex < 0 || !onClearJustCompleted) return;
    const t = setTimeout(() => onClearJustCompleted(), BANNER_AUTO_DISMISS_MS);
    return () => clearTimeout(t);
  }, [justCompletedModuleId, nextStepIndex, onClearJustCompleted]);

  useEffect(() => {
    if (nextStepIndex < 0) return;
    const id = `pipeline-node-${nextStepIndex}`;
    const timer = setTimeout(() => {
      const el = document.getElementById(id);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 400);
    return () => clearTimeout(timer);
  }, [nextStepIndex, justCompletedModuleId]);

  /* New UI: Skill Progress + Daily Missions top row, Pipeline bottom — same layout for light and dark */
  const cardSubtext = darkMode ? 'text-purple-300' : 'text-slate-600';
  const pipelineCardGlass = darkMode
    ? 'bg-gradient-to-br from-indigo-950/50 to-purple-950/50 border-purple-500/30'
    : 'bg-white/90 border-slate-200/80';

  return (
    <div id={skillTreeRefId} className="relative min-h-0 flex flex-col gap-6 flex-1 min-w-0">
      {/* Top row: Skill Progress + Today's Missions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className={`rounded-2xl border p-6 backdrop-blur-sm ${darkMode ? 'bg-gradient-to-br from-indigo-950/50 to-purple-950/50 border-purple-500/30' : 'bg-white/90 border-slate-200/80'}`}>
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-pink-500 rounded-lg flex items-center justify-center shrink-0">
              <Target className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className={`text-xl font-bold ${darkMode ? 'text-white' : 'text-slate-900'}`}>Skill Progress</h2>
              <p className={`text-xs mt-0.5 ${darkMode ? 'text-purple-300' : 'text-slate-500'}`}>Progress across the web</p>
            </div>
          </div>
          <div className="min-h-[260px] flex items-center justify-center py-2">
            <SkillWeb skills={skillProgress} useRelativeLayout darkMode={darkMode} />
          </div>
        </div>

        <DailyMissionsCard course={course} onEnterModule={onEnterModule} darkMode={darkMode} />
      </div>

      {/* Bottom: Pipeline — horizontal module nodes */}
      <div className={`rounded-2xl border p-8 backdrop-blur-sm relative overflow-hidden ${pipelineCardGlass}`}>
        {justCompletedModuleId && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
              darkMode ? 'border-teal-500/50 bg-teal-900/50' : 'border-teal-400/40 bg-teal-50'
            }`}
          >
            <div className={`flex items-center gap-2 ${darkMode ? 'text-teal-200' : 'text-teal-800'}`}>
              <ChevronRight className={`h-5 w-5 ${darkMode ? 'text-teal-400' : 'text-teal-600'}`} />
              <span className="text-sm font-semibold">Moving to next module</span>
            </div>
            {onClearJustCompleted && (
              <button type="button" onClick={onClearJustCompleted} className={`rounded-full p-1.5 ${darkMode ? 'text-teal-300 hover:bg-teal-500/20' : 'text-teal-600 hover:bg-teal-500/20'}`} aria-label="Dismiss">
                <X className="h-4 w-4" />
              </button>
            )}
          </motion.div>
        )}
        <div className="absolute inset-0 opacity-5 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(168, 85, 247, 0.5) 1px, transparent 0)', backgroundSize: '40px 40px' }} />
        <header className="relative flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <h1 className={`text-2xl font-bold tracking-tight ${darkMode ? 'text-white' : 'text-slate-900'}`}>{course.title}</h1>
            {course.description && <p className={`mt-1 text-sm ${cardSubtext}`}>{course.description}</p>}
            <div className="mt-1.5 flex items-center gap-2 text-sm">
              <span className={darkMode ? 'font-medium text-purple-300' : 'font-medium text-[hsl(var(--hatch-primary))]'}>Discovery Pro</span>
              <span className={cardSubtext}>· {completedModuleCount} of {course.modules.length} modules</span>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className={cardSubtext}>Progress: {courseProgressPercent}%</span>
            <div className={`h-2 w-24 overflow-hidden rounded-full ${darkMode ? 'bg-purple-950' : 'bg-slate-200'}`}>
              <motion.div
                className={`h-full rounded-full ${darkMode ? 'bg-gradient-to-r from-cyan-400 to-purple-500' : 'bg-gradient-to-r from-[hsl(var(--hatch-primary-light))] to-[hsl(var(--hatch-primary))]'}`}
                initial={{ width: 0 }}
                animate={{ width: `${courseProgressPercent}%` }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
              />
            </div>
            {headerAction}
          </div>
        </header>
        <div className="relative">
          <PipelineView course={course} onEnterModule={onEnterModule} />
        </div>
      </div>
    </div>
  );
}
