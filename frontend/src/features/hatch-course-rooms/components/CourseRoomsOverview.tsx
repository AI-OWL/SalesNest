'use client';

import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, X, Target, Trophy, Flame, CheckCircle2, Zap } from 'lucide-react';
import { useHatchLearnTheme } from '@/app/hatch/learn/HatchLearnThemeContext';
import { getCallStatus, getModuleProgress } from '../progressStorage';
import { getSkillProgress } from '../skills';
import { SkillWeb } from './SkillWeb';
import { PipelineView } from './PipelineView';
import { DailyMissionsCard } from './DailyMissionsCard';
import type { Course } from '../types';

export interface CourseRoomsOverviewProps {
  course: Course;
  onEnterModule: (moduleId: string) => void;
  skillTreeRefId?: string;
  headerAction?: React.ReactNode;
  justCompletedModuleId?: string | null;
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

  /* ── Theme tokens ── */
  const pageBg = darkMode
    ? 'bg-[#0c0816]'
    : 'bg-[#f4f0fb]';

  const cardGlass = darkMode
    ? 'bg-white/[0.04] border-white/[0.08] backdrop-blur-md'
    : 'bg-white/80 border-slate-200/60 backdrop-blur-sm shadow-sm';

  const textPrimary = darkMode ? 'text-white' : 'text-slate-900';
  const textSecondary = darkMode ? 'text-slate-400' : 'text-slate-500';
  const textMuted = darkMode ? 'text-slate-500' : 'text-slate-400';
  const accentText = darkMode ? 'text-purple-400' : 'text-purple-600';

  const statBg = (color: string) =>
    darkMode ? `bg-${color}-500/10` : `bg-${color}-50`;
  const statIconColor = (color: string) =>
    darkMode ? `text-${color}-400` : `text-${color}-600`;

  return (
    <div id={skillTreeRefId} className={`relative min-h-screen ${pageBg} overflow-hidden`}>
      {/* Gradient mesh background */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden>
        {/* Top-left: warm lavender */}
        <div
          className="absolute rounded-full"
          style={{
            top: '-15%', left: '-10%',
            width: '55%', height: '45%',
            background: darkMode
              ? 'radial-gradient(ellipse, rgba(100,40,220,0.4) 0%, rgba(100,40,220,0) 70%)'
              : 'radial-gradient(ellipse, rgba(180,150,255,0.45) 0%, rgba(180,150,255,0) 70%)',
            filter: 'blur(80px)',
          }}
        />
        {/* Top-right: soft blue */}
        <div
          className="absolute rounded-full"
          style={{
            top: '5%', right: '-8%',
            width: '45%', height: '35%',
            background: darkMode
              ? 'radial-gradient(ellipse, rgba(60,80,200,0.3) 0%, rgba(60,80,200,0) 70%)'
              : 'radial-gradient(ellipse, rgba(160,190,255,0.4) 0%, rgba(160,190,255,0) 70%)',
            filter: 'blur(70px)',
          }}
        />
        {/* Center: pink accent */}
        <div
          className="absolute rounded-full"
          style={{
            top: '35%', left: '20%',
            width: '50%', height: '30%',
            background: darkMode
              ? 'radial-gradient(ellipse, rgba(180,60,180,0.2) 0%, rgba(180,60,180,0) 70%)'
              : 'radial-gradient(ellipse, rgba(255,180,210,0.35) 0%, rgba(255,180,210,0) 70%)',
            filter: 'blur(90px)',
          }}
        />
        {/* Bottom-left: teal/green accent */}
        <div
          className="absolute rounded-full"
          style={{
            top: '60%', left: '-5%',
            width: '40%', height: '35%',
            background: darkMode
              ? 'radial-gradient(ellipse, rgba(40,160,160,0.15) 0%, rgba(40,160,160,0) 70%)'
              : 'radial-gradient(ellipse, rgba(160,230,220,0.3) 0%, rgba(160,230,220,0) 70%)',
            filter: 'blur(80px)',
          }}
        />
        {/* Bottom-right: purple */}
        <div
          className="absolute rounded-full"
          style={{
            top: '70%', right: '0%',
            width: '40%', height: '30%',
            background: darkMode
              ? 'radial-gradient(ellipse, rgba(120,50,220,0.25) 0%, rgba(120,50,220,0) 70%)'
              : 'radial-gradient(ellipse, rgba(190,160,255,0.35) 0%, rgba(190,160,255,0) 70%)',
            filter: 'blur(75px)',
          }}
        />
      </div>
      <div className="relative z-10 max-w-[1400px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 flex flex-col gap-4 sm:gap-6">

        {/* ── Course Header ── */}
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className={`rounded-2xl border p-4 sm:p-6 ${cardGlass}`}
        >
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-start justify-between gap-4">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-purple-500 to-purple-700 flex items-center justify-center shadow-lg shadow-purple-500/20 flex-shrink-0">
                <Zap className="w-5 h-5 sm:w-6 sm:h-6 text-white fill-white" />
              </div>
              <div className="min-w-0 flex-1">
                <h1 className={`text-lg sm:text-2xl font-bold tracking-tight truncate sm:truncate-none ${textPrimary}`}>
                  {course.title}
                </h1>
                {course.description && (
                  <p className={`mt-0.5 text-xs sm:text-sm line-clamp-2 ${textSecondary}`}>{course.description}</p>
                )}
                <div className="mt-1 flex items-center gap-2 text-xs sm:text-sm flex-wrap">
                  <span className={`font-semibold ${accentText}`}>Discovery Pro</span>
                  <span className={textMuted}>
                    · {completedModuleCount} of {course.modules.length} modules
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-shrink-0 self-start sm:self-auto">
              {/* Progress pill */}
              <div className={`flex items-center gap-2 sm:gap-3 rounded-full px-3 sm:px-4 py-2 sm:py-2.5 border ${cardGlass}`}>
                <span className={`text-xs sm:text-sm font-semibold ${textPrimary}`}>
                  {courseProgressPercent}%
                </span>
                <div className={`w-20 sm:w-28 h-1.5 sm:h-2 rounded-full overflow-hidden ${darkMode ? 'bg-white/10' : 'bg-slate-200'}`}>
                  <motion.div
                    className="h-full rounded-full"
                    style={{
                      background:
                        courseProgressPercent === 100
                          ? 'linear-gradient(90deg, #10b981, #059669)'
                          : 'linear-gradient(90deg, #8b5cf6, #7c3aed)',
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
              className={`rounded-xl border px-5 py-3.5 flex items-center justify-between gap-3 ${
                darkMode
                  ? 'border-teal-500/40 bg-teal-900/30'
                  : 'border-teal-300/60 bg-teal-50'
              }`}
            >
              <div className={`flex items-center gap-2.5 ${darkMode ? 'text-teal-200' : 'text-teal-800'}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${darkMode ? 'bg-teal-500/20' : 'bg-teal-100'}`}>
                  <ChevronRight className={`h-5 w-5 ${darkMode ? 'text-teal-400' : 'text-teal-600'}`} />
                </div>
                <span className="text-sm font-semibold">Moving to next module</span>
              </div>
              {onClearJustCompleted && (
                <button
                  type="button"
                  onClick={onClearJustCompleted}
                  className={`rounded-full p-1.5 transition-colors ${
                    darkMode ? 'text-teal-300 hover:bg-teal-500/20' : 'text-teal-600 hover:bg-teal-100'
                  }`}
                  aria-label="Dismiss"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Stats Row ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {[
            {
              icon: CheckCircle2,
              color: 'emerald',
              label: 'Completed',
              value: completedModuleCount,
              sub: `of ${course.modules.length} modules`,
              progress: courseProgressPercent,
            },
            {
              icon: Flame,
              color: 'orange',
              label: 'Day Streak',
              value: Math.max(1, completedModuleCount),
              sub: 'Keep going!',
            },
            {
              icon: Trophy,
              color: 'amber',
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
                className={`rounded-xl sm:rounded-2xl border p-3 sm:p-5 ${cardGlass}`}
              >
                <div className="flex items-center gap-2 sm:gap-3">
                  <div
                    className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center flex-shrink-0 ${
                      darkMode ? `bg-${stat.color}-500/15` : `bg-${stat.color}-50`
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 sm:w-5 sm:h-5 ${
                        darkMode ? `text-${stat.color}-400` : `text-${stat.color}-600`
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className={`text-xl sm:text-2xl font-bold leading-none truncate ${textPrimary}`}>{stat.value}</p>
                    <p className={`text-[10px] sm:text-xs font-medium mt-0.5 ${textMuted}`}>{stat.label}</p>
                  </div>
                </div>
                {stat.progress !== undefined ? (
                  <div className={`mt-3 w-full h-1.5 rounded-full overflow-hidden ${darkMode ? 'bg-white/10' : 'bg-emerald-100'}`}>
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                      style={{ width: `${stat.progress}%` }}
                    />
                  </div>
                ) : (
                  <p className={`text-[11px] mt-2 ${
                    stat.color === 'amber' && completedModuleCount < course.modules.length
                      ? darkMode ? 'text-amber-400' : 'text-amber-600'
                      : textMuted
                  }`}>
                    {stat.sub}
                  </p>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* ── Main Content: Pipeline Hero + Sidebar ── */}
        <div className="flex flex-col lg:flex-row gap-4 sm:gap-6 items-start">
          {/* Pipeline (hero — takes most space) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className={`flex-1 w-full rounded-xl sm:rounded-2xl border overflow-hidden min-w-0 ${cardGlass}`}
          >
            {/* Pipeline section header */}
            <div className={`px-4 sm:px-6 pt-4 sm:pt-5 pb-3 sm:pb-4 border-b ${darkMode ? 'border-white/[0.06]' : 'border-slate-100'}`}>
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${darkMode ? 'bg-purple-500/15' : 'bg-purple-50'}`}>
                  <Target className={`w-4.5 h-4.5 ${accentText}`} />
                </div>
                <div>
                  <h2 className={`text-base font-bold ${textPrimary}`}>Your Journey</h2>
                  <p className={`text-xs ${textMuted}`}>Complete each module to unlock the next</p>
                </div>
              </div>
            </div>
            {/* Subtle dot grid background */}
            <div className="relative">
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  opacity: darkMode ? 0.06 : 0.04,
                  backgroundImage: `radial-gradient(circle at 1px 1px, ${darkMode ? 'rgba(168,85,247,0.9)' : 'rgba(100,80,160,0.6)'} 1px, transparent 0)`,
                  backgroundSize: '28px 28px',
                }}
              />
              <div className="px-2 sm:px-4 overflow-x-hidden">
                <PipelineView course={course} onEnterModule={onEnterModule} darkMode={darkMode} />
              </div>
            </div>
          </motion.div>

          {/* Sidebar: Skill Radar + Missions — STICKY on desktop */}
          <div className="w-full lg:w-[360px] flex-shrink-0 lg:sticky lg:top-6 flex flex-col gap-4 sm:gap-5 self-start">
            {/* Skill Progress */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.3 }}
              className={`rounded-xl sm:rounded-2xl border p-4 sm:p-5 ${cardGlass}`}
            >
              <div className="flex items-center gap-2.5 sm:gap-3 mb-2">
                <div className="w-8 h-8 sm:w-9 sm:h-9 bg-gradient-to-br from-purple-500 to-pink-500 rounded-lg flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <h2 className={`text-sm sm:text-base font-bold ${textPrimary}`}>Skill Progress</h2>
                  <p className={`text-[10px] sm:text-[11px] ${textMuted}`}>Progress across the web</p>
                </div>
              </div>
              <div className="min-h-[180px] sm:min-h-[240px] flex items-center justify-center py-1">
                <SkillWeb skills={skillProgress} useRelativeLayout darkMode={darkMode} />
              </div>
            </motion.div>

            {/* Daily Missions */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.4 }}
            >
              <DailyMissionsCard course={course} onEnterModule={onEnterModule} darkMode={darkMode} />
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}