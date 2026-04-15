'use client';

import { useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, X, Target, Trophy, Flame, CheckCircle2, Mic } from 'lucide-react';
import { cn } from '@/lib/utils';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { LB_CARD_OUTER, LB_METRIC_CELL } from '@/lib/hatchLearnDashboardChrome';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';
import { authFetch } from '@/lib/api/authFetch';
import { useHatchLearnTheme } from '@/app/hatch/learn/HatchLearnThemeContext';
import { getCallStatus, getModuleProgress } from '../progressStorage';
import { PipelineView } from './PipelineView';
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

interface CapstoneEligibility {
  eligible: boolean;
  reason: string | null;
  passing_score: number;
  total_modules: number;
  modules_completed_before_final: number;
}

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

  const goToPreviousPage = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.push('/home');
  }, [router]);

  const { data: capstone } = useQuery({
    queryKey: ['hatch-capstone-eligibility'],
    queryFn: async () => {
      const r = await authFetch<CapstoneEligibility>('/api/hatch/learn/capstone/eligibility');
      if (r.error || !r.data) return null;
      return r.data;
    },
    staleTime: 45_000,
  });

  const completedModuleCount = course.modules.filter(
    (m) => getCallStatus(course.id, m.id) === 'success',
  ).length;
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

  const stats = [
    {
      icon: CheckCircle2,
      label: 'Completed',
      value: `${completedModuleCount}/${course.modules.length}`,
      hint: `${courseProgressPercent}% done`,
      accent: '#22c55e',
      progress: courseProgressPercent,
    },
    {
      icon: Flame,
      label: 'Day Streak',
      value: `${Math.max(1, completedModuleCount)}d`,
      hint: 'Keep going!',
      accent: '#f59e0b',
    },
    {
      icon: Trophy,
      label: 'XP Earned',
      value: (completedModuleCount * 100).toLocaleString(),
      hint: completedModuleCount < course.modules.length ? '+200 XP for completing all' : 'All complete!',
      accent: '#e53935',
    },
  ];

  const statCellShell = [
    cn(LB_METRIC_CELL, 'border-l-[3px] border-l-emerald-500'),
    cn(LB_METRIC_CELL, 'border-l-[3px] border-l-amber-500'),
    cn(LB_METRIC_CELL, 'border-l-[3px] border-l-primary'),
  ];

  return (
    <div id={skillTreeRefId} className={cn(darkMode && 'dark', 'flex min-h-screen min-w-0 flex-1 flex-col')}>
      <HatchLearnDashboardShell className="min-h-0 flex-1" innerClassName="gap-5 pb-10 pt-4 sm:gap-6 sm:pt-5">
        {/* ── HERO HEADER CARD (aligned with Hatch Learn overview) ── */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div className={cn(LB_CARD_OUTER, 'border-l-[3px] border-l-primary')}>
            <div className="sn-aurora-hero pointer-events-none absolute inset-0 opacity-[0.14] dark:opacity-[0.28]" />
            <div className="sn-panel-dark-only relative bg-gradient-to-br from-slate-100 via-card to-slate-200/50 px-5 py-5 sm:px-7 sm:py-6 dark:from-slate-950 dark:via-card dark:to-slate-900/70">
              <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <TrainingFlowBackButton onBack={goToPreviousPage} ariaLabel="Back" className="mt-1 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-black uppercase tracking-[0.22em] text-primary/90">Active course</p>
                    <h1 className="mt-1 truncate text-xl font-black tracking-tight text-foreground dark:text-zinc-100 sm:text-2xl">
                      {course.title}
                    </h1>
                    {course.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground sm:text-sm">{course.description}</p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-bold text-primary">Discovery Pro</span>
                      <span>· {completedModuleCount} of {course.modules.length} modules</span>
                    </div>
                  </div>
                </div>
                {headerAction && <div className="shrink-0">{headerAction}</div>}
              </div>

              <div className="relative mt-4 sm:mt-5">
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    {completedModuleCount} of {course.modules.length} modules
                  </span>
                  <span className="font-black text-foreground dark:text-zinc-100">{courseProgressPercent}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted dark:bg-white/10">
                  <motion.div
                    className={cn(
                      'h-full rounded-full',
                      courseProgressPercent === 100
                        ? 'bg-emerald-500'
                        : 'bg-gradient-to-r from-primary to-red-400 dark:from-primary dark:to-red-400/90',
                    )}
                    initial={{ width: 0 }}
                    animate={{ width: `${courseProgressPercent}%` }}
                    transition={{ duration: 0.7, ease: 'easeOut' }}
                  />
                </div>
              </div>
            </div>
          </div>
        </motion.div>

          {/* ── COMPLETION BANNER ── */}
        <AnimatePresence>
          {justCompletedModuleId && (
            <motion.div
              initial={{ opacity: 0, y: -8, height: 0 }}
              animate={{ opacity: 1, y: 0, height: 'auto' }}
              exit={{ opacity: 0, y: -4, height: 0 }}
              className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] px-5 py-3.5 dark:border-emerald-500/25 dark:bg-emerald-500/10"
            >
              <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-400">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 dark:bg-emerald-500/20">
                  <ChevronRight className="h-5 w-5" />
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

        {/* ── STAT CARDS ── */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.1 + i * 0.07 }}
              className={cn(statCellShell[i], 'relative overflow-hidden p-3 sm:p-4')}
            >
              <div className="relative">
                <div className="mb-2 flex items-center justify-between gap-1">
                  <span className="text-[9px] font-black uppercase tracking-[0.18em]" style={{ color: s.accent }}>
                    {s.label}
                  </span>
                  <s.icon className="h-3.5 w-3.5 opacity-80" style={{ color: s.accent }} />
                </div>
                <p className="text-xl font-black tabular-nums text-foreground dark:text-zinc-100 sm:text-2xl">{s.value}</p>
                {s.progress !== undefined ? (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted dark:bg-white/10">
                    <div className="h-full rounded-full transition-all" style={{ width: `${s.progress}%`, background: s.accent }} />
                  </div>
                ) : (
                  <p className="mt-1 text-[10px] text-muted-foreground">{s.hint}</p>
                )}
              </div>
            </motion.div>
          ))}
        </div>

        {/* ── CAPSTONE ── */}
        {capstone && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className={cn(
              'rounded-2xl border px-4 py-4 sm:px-5 sm:py-5',
              capstone.eligible
                ? 'border-primary/25 bg-primary/[0.04] dark:border-primary/30 dark:bg-primary/10'
                : 'border-border bg-muted/40 dark:bg-white/[0.04]',
            )}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p
                  className={cn(
                    'text-xs font-bold uppercase tracking-wider',
                    capstone.eligible ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  Final certification
                </p>
                <p className="mt-1 text-sm font-semibold text-foreground dark:text-zinc-100">
                  {capstone.eligible
                    ? 'Voice exam unlocked — prove the playbook on a live customer call.'
                    : 'Voice certification (customer roleplay with curriculum-aware AI).'}
                </p>
                {!capstone.eligible && capstone.reason && (
                  <p className="mt-1 text-xs text-muted-foreground">{capstone.reason}</p>
                )}
                {capstone.eligible && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Pass target: {capstone.passing_score}%+ · Same reporting as Training Hub.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => router.push('/hatch/learn/capstone')}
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
          </motion.div>
        )}

        {/* ── JOURNEY SECTION HEADER ── */}
        <div className="flex items-center gap-3 px-1">
          <div className="h-[18px] w-[3px] shrink-0 rounded-sm bg-primary" />
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-muted-foreground">Your journey</p>
            <p className="text-xs text-muted-foreground">
              {demoUnlockAllModules ? 'Demo mode — every module is open.' : 'Complete each module to unlock the next.'}
            </p>
          </div>
        </div>

        {/* ── PIPELINE MAP ── */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="w-full overflow-x-hidden"
        >
          <PipelineView
            course={course}
            onEnterModule={onEnterModule}
            darkMode={darkMode}
            unlockAllModules={demoUnlockAllModules}
          />
        </motion.div>
      </HatchLearnDashboardShell>
    </div>
  );
}