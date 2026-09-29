'use client';

import { useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, ChevronRight, Mic, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';
import { useHatchLearnTheme } from '@/app/(shell)/(workspace)/hatch/learn/HatchLearnThemeContext';
import { getCapstoneEligibility } from '@/features/hatch-learning/api';
import { getModuleProgress, isPipelineModuleComplete } from '../progressStorage';
import { PipelineView } from './PipelineView';
import { BattlecardDeckHeaderButton } from '../screenFlow/interactions/BattlecardDeck';
import { useAuthStore } from '@/store/authStore';
import type { Course } from '../types';

export interface CourseRoomsOverviewProps {
  course: Course;
  onEnterModule: (moduleId: string) => void;
  skillTreeRefId?: string;
  headerAction?: React.ReactNode;
  justCompletedModuleId?: string | null;
  onClearJustCompleted?: () => void;
  demoUnlockAllModules?: boolean;
}

function getCourseProgressPercent(course: Course, courseId: string): number {
  if (course.modules.length === 0) return 0;
  const total = course.modules.reduce((acc, m) => acc + getModuleProgress(courseId, m.id, m.blocks.length), 0);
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
  demoUnlockAllModules = false,
}: CourseRoomsOverviewProps) {
  const router = useRouter();
  const { darkMode } = useHatchLearnTheme();
  const repId = useAuthStore((s) => s.user?.id) ?? undefined;

  const goToPreviousPage = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.push('/home');
  }, [router]);

  const { data: capstone } = useQuery({
    queryKey: ['hatch-capstone-eligibility', course.id],
    queryFn: async () => {
      const r = await getCapstoneEligibility({ courseId: course.id });
      if (r.error || !r.data) return null;
      return r.data;
    },
    staleTime: 45_000,
  });

  const completedModuleCount = course.modules.filter((m) => isPipelineModuleComplete(course.id, m)).length;
  const courseProgressPercent = getCourseProgressPercent(course, course.id);

  const completedIndex = justCompletedModuleId
    ? course.modules.findIndex((m) => m.id === justCompletedModuleId)
    : -1;
  const nextStepIndex =
    completedIndex >= 0 && completedIndex < course.modules.length - 1
      ? completedIndex + 1
      : -1;

  useEffect(() => {
    if (!justCompletedModuleId || nextStepIndex < 0 || !onClearJustCompleted) return;
    const t = setTimeout(() => onClearJustCompleted(), BANNER_AUTO_DISMISS_MS);
    return () => clearTimeout(t);
  }, [justCompletedModuleId, nextStepIndex, onClearJustCompleted]);

  useEffect(() => {
    if (nextStepIndex < 0) return;
    const timer = setTimeout(() => {
      document.getElementById(`pipeline-node-${nextStepIndex}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 400);
    return () => clearTimeout(timer);
  }, [nextStepIndex, justCompletedModuleId]);

  return (
    <div id={skillTreeRefId} className={cn(darkMode && 'dark', 'flex min-h-screen min-w-0 flex-1 flex-col')}>
      <HatchLearnDashboardShell className="min-h-0 flex-1" innerClassName="gap-5 pb-10 pt-4 sm:gap-6 sm:pt-5">

        {/* ── HEADER ───────────────────────────────────────────────────── */}
        <div className="flex items-start gap-3">
          <TrainingFlowBackButton onBack={goToPreviousPage} ariaLabel="Back" className="mt-1 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-widest text-primary/80">Your course</p>
            <h1 className="mt-0.5 truncate text-xl font-bold tracking-tight text-foreground dark:text-zinc-100 sm:text-2xl">
              {course.title}
            </h1>
            {course.description && (
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{course.description}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <BattlecardDeckHeaderButton repId={repId} />
            {headerAction}
          </div>
        </div>

        {/* ── PROGRESS BAR ─────────────────────────────────────────────── */}
        <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              {completedModuleCount} of {course.modules.length} modules complete
            </span>
            <span className="font-bold text-foreground dark:text-zinc-100">{courseProgressPercent}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted dark:bg-white/10">
            <motion.div
              className={cn(
                'h-full rounded-full',
                courseProgressPercent === 100
                  ? 'bg-emerald-500'
                  : 'bg-gradient-to-r from-primary to-red-400',
              )}
              initial={{ width: 0 }}
              animate={{ width: `${courseProgressPercent}%` }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
            />
          </div>
        </div>

        {/* ── COMPLETION BANNER ────────────────────────────────────────── */}
        <AnimatePresence>
          {justCompletedModuleId && (
            <motion.div
              initial={{ opacity: 0, y: -8, height: 0 }}
              animate={{ opacity: 1, y: 0, height: 'auto' }}
              exit={{ opacity: 0, y: -4, height: 0 }}
              className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] px-5 py-3.5 dark:border-emerald-500/25 dark:bg-emerald-500/10"
            >
              <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-400">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/15">
                  <ChevronRight className="h-4 w-4" />
                </div>
                <span className="text-sm font-semibold">Moving to next module</span>
              </div>
              {onClearJustCompleted && (
                <button
                  type="button"
                  onClick={onClearJustCompleted}
                  className="rounded-full p-1.5 text-emerald-700 transition-colors hover:bg-emerald-500/10 dark:text-emerald-400"
                  aria-label="Dismiss"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── CAPSTONE ─────────────────────────────────────────────────── */}
        {capstone && (
          <div
            className={cn(
              'rounded-xl border px-4 py-4',
              capstone.eligible
                ? 'border-primary/25 bg-primary/[0.04] dark:border-primary/30 dark:bg-primary/10'
                : 'border-border bg-muted/30 dark:bg-white/[0.04]',
            )}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className={cn('text-xs font-bold uppercase tracking-wider', capstone.eligible ? 'text-primary' : 'text-muted-foreground')}>
                  Final certification
                </p>
                <p className="mt-1 text-sm font-semibold text-foreground dark:text-zinc-100">
                  {capstone.eligible
                    ? 'Voice exam unlocked. Prove the playbook in a live prospect conversation.'
                    : 'Voice certification. Practice a prospect conversation in Hatch.'}
                </p>
                {!capstone.eligible && capstone.reason && (
                  <p className="mt-1 text-xs text-muted-foreground">{capstone.reason}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  router.push(
                    `/hatch/learn/capstone?course_id=${encodeURIComponent(course.id)}`,
                  )
                }
                className={cn(
                  'inline-flex shrink-0 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold transition-all',
                  capstone.eligible
                    ? 'bg-primary text-primary-foreground shadow-md shadow-primary/25 hover:bg-primary/90'
                    : 'border border-border bg-background text-foreground hover:bg-muted dark:border-white/10 dark:bg-white/5',
                )}
              >
                <Mic className="h-4 w-4" />
                {capstone.eligible ? 'Start exam' : 'Details'}
              </button>
            </div>
          </div>
        )}

        {/* ── MODULE PIPELINE ──────────────────────────────────────────── */}
        <div>
          <p className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground px-1">
            {demoUnlockAllModules ? 'Demo mode — every module is open.' : 'Your modules'}
          </p>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="w-full overflow-x-hidden"
          >
            <PipelineView
              course={course}
              onEnterModule={onEnterModule}
              darkMode={darkMode}
              unlockAllModules={demoUnlockAllModules}
            />
          </motion.div>
        </div>

      </HatchLearnDashboardShell>
    </div>
  );
}
