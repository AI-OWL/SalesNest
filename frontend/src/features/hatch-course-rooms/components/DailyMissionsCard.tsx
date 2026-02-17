'use client';

import { Target, Rocket, MessageSquare, Award, ChevronRight, type LucideIcon } from 'lucide-react';
import { getCallStatus } from '../progressStorage';
import type { Course } from '../types';

const MISSION_ICONS: LucideIcon[] = [Target, Rocket, MessageSquare];

export interface DailyMissionsCardProps {
  course: Course;
  onEnterModule?: (moduleId: string) => void;
  darkMode?: boolean;
}

export function DailyMissionsCard({ course, onEnterModule, darkMode = false }: DailyMissionsCardProps) {
  const { id: courseId, modules } = course;
  const missions = modules.slice(0, 5).map((module, index) => ({
    id: module.id,
    title: module.title,
    completed: getCallStatus(courseId, module.id) === 'success',
    progress: getCallStatus(courseId, module.id) === 'success' ? 1 : 0,
    total: 1,
    icon: MISSION_ICONS[index % MISSION_ICONS.length],
  }));

  const bonusXP = 200;

  /* Theme tokens */
  const cardGlass = darkMode
    ? 'bg-white/[0.04] border-white/[0.08] backdrop-blur-md'
    : 'bg-white/80 border-slate-200/60 backdrop-blur-sm shadow-sm';
  const textPrimary = darkMode ? 'text-white' : 'text-slate-900';
  const textSecondary = darkMode ? 'text-slate-400' : 'text-slate-500';
  const textMuted = darkMode ? 'text-slate-500' : 'text-slate-400';

  const missionBg = (completed: boolean) =>
    completed
      ? darkMode ? 'bg-purple-500/[0.08] border-purple-500/20 hover:border-purple-500/30' : 'bg-purple-50/80 border-purple-200/60 hover:border-purple-300'
      : darkMode ? 'bg-white/[0.03] border-white/[0.06] hover:border-white/[0.12]' : 'bg-slate-50/80 border-slate-200/60 hover:border-slate-300';

  return (
    <div className={`rounded-xl sm:rounded-2xl border p-4 sm:p-5 ${cardGlass}`}>
      <div className="flex items-center justify-between mb-3 sm:mb-5">
        <h3 className={`text-sm sm:text-base font-bold ${textPrimary}`}>Today&apos;s Missions</h3>
        <button type="button" className={`text-xs font-semibold ${darkMode ? 'text-purple-400 hover:text-purple-300' : 'text-purple-600 hover:text-purple-700'} transition-colors`}>
          View All
        </button>
      </div>

      <div className="flex flex-col gap-2 sm:gap-2.5">
        {missions.map((mission) => {
          const Icon = mission.icon;
          return (
            <button
              key={mission.id}
              type="button"
              onClick={() => onEnterModule?.(mission.id)}
              className={`group w-full rounded-lg sm:rounded-xl px-3 sm:px-3.5 py-2.5 sm:py-3 border flex items-center gap-2.5 sm:gap-3 text-left transition-all duration-200 ${missionBg(mission.completed)}`}
            >
              {/* Icon */}
              <div
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
                  mission.completed
                    ? 'bg-purple-500'
                    : darkMode ? 'bg-purple-500/15' : 'bg-purple-100'
                }`}
              >
                {mission.completed ? (
                  <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <Icon className={`w-4 h-4 ${darkMode ? 'text-purple-400' : 'text-purple-600'}`} />
                )}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <p className={`text-xs sm:text-sm font-semibold truncate ${mission.completed ? (darkMode ? 'text-purple-300' : 'text-slate-700') : textPrimary}`}>
                  {mission.title}
                </p>
                <div className={`mt-1.5 w-full h-1.5 rounded-full overflow-hidden ${darkMode ? 'bg-white/[0.06]' : 'bg-slate-200/80'}`}>
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      mission.completed ? 'bg-purple-500' : 'bg-purple-500'
                    }`}
                    style={{ width: `${(mission.progress / mission.total) * 100}%` }}
                  />
                </div>
              </div>

              {/* Count + arrow */}
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <span className={`text-xs font-bold ${mission.completed ? (darkMode ? 'text-purple-400' : 'text-purple-600') : textMuted}`}>
                  {mission.progress}/{mission.total}
                </span>
                <ChevronRight className={`w-3.5 h-3.5 ${textMuted} group-hover:translate-x-0.5 transition-transform`} />
              </div>
            </button>
          );
        })}
      </div>

      {/* Bonus XP */}
      <div className={`mt-3 sm:mt-4 rounded-lg sm:rounded-xl px-3 sm:px-4 py-3 sm:py-3.5 border flex items-center justify-between ${
        darkMode
          ? 'bg-amber-500/[0.08] border-amber-500/20'
          : 'bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200/50'
      }`}>
        <div>
          <p className={`text-sm font-bold ${darkMode ? 'text-amber-300' : 'text-amber-700'}`}>
            Bonus: {bonusXP} XP
          </p>
          <p className={`text-[11px] ${darkMode ? 'text-amber-400/60' : 'text-amber-600/70'}`}>
            Complete all missions
          </p>
        </div>
        <Award className={`w-6 h-6 ${darkMode ? 'text-amber-400' : 'text-amber-500'} flex-shrink-0`} />
      </div>
    </div>
  );
}