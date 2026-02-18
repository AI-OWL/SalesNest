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

  const cardGlass = darkMode
    ? 'bg-card/50 border-border backdrop-blur-md'
    : 'bg-card/80 border-border backdrop-blur-sm shadow-sm';
  const textPrimary = 'text-foreground';
  const textMuted = 'text-muted-foreground';

  const missionBg = (completed: boolean) =>
    completed
      ? 'bg-primary/10 border-primary/20 hover:border-primary/30'
      : darkMode ? 'bg-card/30 border-border hover:border-border' : 'bg-muted/50 border-border hover:border-border';

  return (
    <div className={`rounded-xl sm:rounded-2xl border p-4 sm:p-5 ${cardGlass}`}>
      <div className="flex items-center justify-between mb-3 sm:mb-5">
        <h3 className={`text-sm sm:text-base font-bold ${textPrimary}`}>Today&apos;s Missions</h3>
        <button type="button" className="text-xs font-semibold text-primary hover:text-primary-hover transition-colors">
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
                  mission.completed ? 'bg-primary' : 'bg-primary/10'
                }`}
              >
                {mission.completed ? (
                  <svg className="w-4 h-4 text-primary-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <Icon className="w-4 h-4 text-primary" />
                )}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <p className={`text-xs sm:text-sm font-semibold truncate ${mission.completed ? 'text-muted-foreground' : textPrimary}`}>
                  {mission.title}
                </p>
                <div className="mt-1.5 w-full h-1.5 rounded-full overflow-hidden bg-muted">
                  <div
                    className="h-full rounded-full transition-all duration-500 bg-primary"
                    style={{ width: `${(mission.progress / mission.total) * 100}%` }}
                  />
                </div>
              </div>

              {/* Count + arrow */}
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <span className={`text-xs font-bold ${mission.completed ? 'text-primary' : textMuted}`}>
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