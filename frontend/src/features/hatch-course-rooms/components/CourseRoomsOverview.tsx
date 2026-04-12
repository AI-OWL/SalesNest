'use client';

import { useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, X, Target, Trophy, Flame, CheckCircle2, Mic } from 'lucide-react';
import { cn } from '@/lib/utils';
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
  /** Demo / QA: unlock every module on the map and light the full path. */
  demoUnlockAllModules?: boolean;
}

function getCourseProgressPercent(course: Course, courseId: string): number {
  if (course.modules.length === 0) return 0;
  const total = course.modules.reduce((acc, m) => {
    return acc + getModuleProgress(courseId, m.id, m.blocks.length);
  }, 0);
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
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/home');
    }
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
    const id = `pipeline-node-${nextStepIndex}`;
    const timer = setTimeout(() => {
      const el = document.getElementById(id);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 400);
    return () => clearTimeout(timer);
  }, [nextStepIndex, justCompletedModuleId]);

  const textPrimary = 'text-foreground';
  const textSecondary = 'text-muted-foreground';
  const textMuted = 'text-muted-foreground';
  const accentText = 'text-hatchFlow-accent';

  const statTheme = (color: string) => {
    if (color === 'success') return { bg: 'bg-success/10', text: 'text-success' };
    if (color === 'streak') return { bg: 'bg-streak/10', text: 'text-streak' };
    if (color === 'accent') return { bg: 'bg-accent/10', text: 'text-accent' };
    return { bg: 'bg-muted', text: 'text-muted-foreground' };
  };

  return (
    <div id={skillTreeRefId} className={cn(darkMode && 'dark')}>
      <div className={cn('relative min-h-screen overflow-hidden', 'bg-background')}>
      {/* Gradient mesh (only in dark mode) */}
      {darkMode && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden>
          <div className="absolute rounded-full" style={{ top: '-15%', left: '-10%', width: '55%', height: '45%', background: 'radial-gradient(ellipse, hsl(var(--mesh-blob-1) / 0.22) 0%, transparent 70%)', filter: 'blur(80px)' }} />
          <div className="absolute rounded-full" style={{ top: '5%', right: '-8%', width: '45%', height: '35%', background: 'radial-gradient(ellipse, hsl(var(--mesh-blob-2) / 0.18) 0%, transparent 70%)', filter: 'blur(70px)' }} />
          <div className="absolute rounded-full" style={{ top: '35%', left: '20%', width: '50%', height: '30%', background: 'radial-gradient(ellipse, hsl(var(--mesh-blob-3) / 0.16) 0%, transparent 70%)', filter: 'blur(90px)' }} />
          <div className="absolute rounded-full" style={{ top: '60%', left: '-5%', width: '40%', height: '35%', background: 'radial-gradient(ellipse, hsl(var(--mesh-blob-4) / 0.14) 0%, transparent 70%)', filter: 'blur(80px)' }} />
          <div className="absolute rounded-full" style={{ top: '70%', right: '0%', width: '40%', height: '30%', background: 'radial-gradient(ellipse, hsl(var(--mesh-blob-5) / 0.16) 0%, transparent 70%)', filter: 'blur(75px)' }} />
        </div>
      )}
      <div className="relative z-10 mx-auto flex w-full flex-col gap-4 px-0 py-4 sm:gap-6 sm:py-6">

        {/* ── Course Header (no heavy card; just content floating on background) ── */}
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="px-1 pb-2 sm:px-2 sm:pb-3"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
            <div className="flex min-w-0 flex-1 items-start gap-3 sm:gap-4">
              <TrainingFlowBackButton
                onBack={goToPreviousPage}
                ariaLabel="Back to previous page"
                className="mt-0.5 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <h1 className={`text-lg sm:text-2xl font-bold tracking-tight truncate sm:truncate-none ${textPrimary}`}>
                  {course.title}
                </h1>
                {course.description && (
                  <p className={`mt-0.5 text-xs sm:text-sm line-clamp-2 ${textSecondary}`}>{course.description}</p>
                )}
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                  <span className={`font-semibold ${accentText}`}>Discovery Pro</span>
                  <span className={textMuted}>
                    · {completedModuleCount} of {course.modules.length} modules
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-shrink-0 items-center gap-3 self-start sm:self-auto">
              {/* Progress — no card border (blends with learn shell) */}
              <div
                className={cn(
                  'flex items-center gap-2 rounded-full px-3 py-2 sm:gap-3 sm:px-4 sm:py-2.5',
                  darkMode ? 'bg-black/20' : 'bg-muted/50',
                )}
              >
                <span className={`text-xs font-semibold tabular-nums sm:text-sm ${textPrimary}`}>
                  {courseProgressPercent}%
                </span>
                <div
                  className={cn(
                    'h-2 w-24 overflow-hidden rounded-full sm:w-32',
                    darkMode ? 'bg-white/12 ring-1 ring-white/5' : 'bg-muted',
                  )}
                >
                  <motion.div
                    className="h-full rounded-full"
                    style={{
                      background: courseProgressPercent === 100
                        ? 'linear-gradient(90deg, hsl(var(--success)), hsl(var(--success) / 0.9))'
                        : 'linear-gradient(90deg, hsl(var(--hatch-flow-accent)), hsl(var(--hatch-flow-accent) / 0.88))',
                    }}
                    initial={{ width: 0 }}
                    animate={{ width: `${courseProgressPercent}%` }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                  />
                </div>
              </div>
              {headerAction}
            </div>
          </div>
        </motion.header>

        {/* ── Completion banner ── */}
        <AnimatePresence>
          {justCompletedModuleId && (
            <motion.div
              initial={{ opacity: 0, y: -8, height: 0 }}
              animate={{ opacity: 1, y: 0, height: 'auto' }}
              exit={{ opacity: 0, y: -4, height: 0 }}
              className="rounded-xl border border-success/40 bg-success/10 px-5 py-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 text-success">
                <div className="w-8 h-8 rounded-full flex items-center justify-center bg-success/20">
                  <ChevronRight className="h-5 w-5 text-success" />
                </div>
                <span className="text-sm font-semibold">Moving to next module</span>
              </div>
              {onClearJustCompleted && (
                <button
                  type="button"
                  onClick={onClearJustCompleted}
                  className="rounded-full p-1.5 text-success hover:bg-success/20 transition-colors"
                  aria-label="Dismiss"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Stats Row (soft floating chips instead of heavy cards) ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {[
            {
              icon: CheckCircle2,
              color: 'success',
              label: 'Completed',
              value: completedModuleCount,
              sub: `of ${course.modules.length} modules`,
              progress: courseProgressPercent,
            },
            {
              icon: Flame,
              color: 'streak',
              label: 'Day Streak',
              value: Math.max(1, completedModuleCount),
              sub: 'Keep going!',
            },
            {
              icon: Trophy,
              color: 'accent',
              label: 'XP Earned',
              value: completedModuleCount * 100,
              sub:
                completedModuleCount < course.modules.length
                  ? '+200 XP for completing all'
                  : 'All missions complete!',
            },
          ].map((stat, i) => {
            const Icon = stat.icon;
            return (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.1 + i * 0.08 }}
                className={cn(
                  'rounded-2xl border px-3 py-3 backdrop-blur-sm sm:px-4 sm:py-3.5',
                  darkMode
                    ? 'border-border bg-card/90 shadow-md shadow-black/20'
                    : 'border-border bg-card shadow-sm',
                )}
              >
                <div className="flex items-center gap-2 sm:gap-3">
                  <div
                    className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center flex-shrink-0 ${statTheme(stat.color).bg}`}
                  >
                    <Icon className={`w-4 h-4 sm:w-5 sm:h-5 ${statTheme(stat.color).text}`} />
                  </div>
                  <div className="min-w-0">
                    <p className={`text-xl sm:text-2xl font-bold leading-none truncate ${textPrimary}`}>{stat.value}</p>
                    <p className={`text-[10px] sm:text-xs font-medium mt-0.5 ${textMuted}`}>{stat.label}</p>
                  </div>
                </div>
                {stat.progress !== undefined ? (
                  <div
                    className={cn(
                      'mt-3 h-2 w-full overflow-hidden rounded-full',
                      darkMode ? 'bg-white/10' : 'bg-muted',
                    )}
                  >
                    <div
                      className="h-full rounded-full bg-success transition-all duration-500"
                      style={{ width: `${stat.progress}%` }}
                    />
                  </div>
                ) : (
                  <p className={`text-[11px] mt-2 ${
                    stat.color === 'accent' && completedModuleCount < course.modules.length
                      ? statTheme(stat.color).text
                      : textMuted
                  }`}>
                    {stat.sub}
                  </p>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* ── Final certification (voice exam) ── */}
        {capstone && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className={`rounded-2xl border px-4 py-4 sm:px-5 sm:py-5 ${
              capstone.eligible
                ? 'border-violet-500/35 bg-gradient-to-r from-violet-500/10 to-fuchsia-500/5'
                : 'border-border/50 bg-background/10'
            }`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className={`text-xs font-bold uppercase tracking-wider ${capstone.eligible ? 'text-violet-300' : textMuted}`}>
                  Final certification
                </p>
                <p className={`mt-1 text-sm font-semibold ${textPrimary}`}>
                  {capstone.eligible
                    ? 'Voice exam unlocked — prove the playbook on a live customer call.'
                    : 'Voice certification (customer roleplay with curriculum-aware AI).'}
                </p>
                {!capstone.eligible && capstone.reason && (
                  <p className={`mt-1 text-xs ${textSecondary}`}>{capstone.reason}</p>
                )}
                {capstone.eligible && (
                  <p className={`mt-1 text-xs ${textMuted}`}>
                    Pass target: {capstone.passing_score}%+ · Same reporting as Training Hub.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => router.push('/hatch/learn/capstone')}
                className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold transition-colors ${
                  capstone.eligible
                    ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md hover:brightness-110'
                    : 'border border-border bg-card/80 text-foreground hover:bg-muted'
                }`}
              >
                <Mic className="h-4 w-4" />
                {capstone.eligible ? 'Start exam' : 'Details'}
              </button>
            </div>
          </motion.div>
        )}

        {/* ── Main Content: Pipeline Hero ── */}
        <div className="flex flex-col gap-4 sm:gap-6 items-stretch">
          {/* Pipeline (hero — no outer card, just header + path on background) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="flex-1 w-full min-w-0 space-y-2 sm:space-y-3"
          >
            {/* Pipeline section header */}
            <div className="px-1 sm:px-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-xl border sm:h-10 sm:w-10',
                    darkMode
                      ? 'border-teal-500/30 bg-teal-500/15 text-teal-300'
                      : 'border-teal-600/25 bg-teal-500/10 text-teal-700',
                  )}
                >
                  <Target className="h-4 w-4 sm:h-[18px] sm:w-[18px]" strokeWidth={2.25} />
                </div>
                <div>
                  <h2 className={`text-base font-bold ${textPrimary}`}>Your Journey</h2>
                  <p className={`text-xs ${textMuted}`}>
                    {demoUnlockAllModules
                      ? 'Demo mode: every module is open — open any stop on the path to test.'
                      : 'Complete each module to unlock the next.'}
                  </p>
                </div>
              </div>
            </div>
            {/* Pipeline path */}
            <div className="px-0 sm:px-1 overflow-x-hidden">
              <PipelineView
                course={course}
                onEnterModule={onEnterModule}
                darkMode={darkMode}
                unlockAllModules={demoUnlockAllModules}
              />
            </div>
          </motion.div>

        </div>
      </div>
      </div>
    </div>
  );
}