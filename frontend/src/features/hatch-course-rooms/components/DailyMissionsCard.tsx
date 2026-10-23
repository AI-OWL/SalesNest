'use client';

import { Target, Rocket, MessageSquare, Award, ChevronRight, type LucideIcon } from 'lucide-react';
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay';
import { isPipelineModuleComplete } from '../progressStorage';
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
    title: formatLibraryCourseTitle(module.title),
    completed: isPipelineModuleComplete(courseId, module),
    progress: isPipelineModuleComplete(courseId, module) ? 1 : 0,
    total: 1,
    icon: MISSION_ICONS[index % MISSION_ICONS.length],
  }));

  const bonusXP = 200;

  const cardGlass = darkMode
    ? 'bg-card border-border'
    : 'bg-card border-border shadow-sm';
  const textPrimary = 'text-foreground';
  const textMuted = 'text-muted-foreground';

  const missionBg = (completed: boolean) =>
    completed
      ? 'bg-hatchFlow-accent/10 border-hatchFlow-accent/20 hover:border-hatchFlow-accent/30'
      : darkMode ? 'bg-card/30 border-border hover:border-border' : 'bg-muted/50 border-border hover:border-border';

  return (
    <div className={`rounded-xl sm:rounded-2xl border p-4 sm:p-5 ${cardGlass}`}>
      <div className="flex items-center justify-between mb-3 sm:mb-5">
        <h3 className={`text-sm sm:text-base font-bold ${textPrimary}`}>Today&apos;s Missions</h3>
        <button type="button" className="text-xs font-semibold text-hatchFlow-accent hover:text-hatchFlow-accent-hover transition-colors">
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
                  mission.completed ? 'bg-hatchFlow-accent' : 'bg-hatchFlow-accent/10'
                }`}
              >
                {mission.completed ? (
                  <svg className="w-4 h-4 text-hatchFlow-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <Icon className="w-4 h-4 text-hatchFlow-accent" />
                )}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <p className={`text-xs sm:text-sm font-semibold truncate ${mission.completed ? 'text-muted-foreground' : textPrimary}`}>
                  {mission.title}
                </p>
                <div className="mt-1.5 w-full h-1.5 rounded-full overflow-hidden bg-muted">
                  <div
                    className="h-full rounded-full transition-all duration-500 bg-hatchFlow-accent"
                    style={{ width: `${(mission.progress / mission.total) * 100}%` }}
                  />
                </div>
              </div>

              {/* Count + arrow */}
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <span className={`text-xs font-bold ${mission.completed ? 'text-hatchFlow-accent' : textMuted}`}>
                  {mission.progress}/{mission.total}
                </span>
                <ChevronRight className={`w-3.5 h-3.5 ${textMuted} group-hover:translate-x-0.5 transition-transform`} />
              </div>
            </button>
          );
        })}
      </div>

      {/* Bonus XP */}
      <div className="mt-3 sm:mt-4 rounded-lg sm:rounded-xl px-3 sm:px-4 py-3 sm:py-3.5 border border-accent/20 bg-accent/10 flex items-center justify-between">
        <div>
          <p className="text-sm font-bold text-accent-foreground">
            Bonus: {bonusXP} XP
          </p>
          <p className="text-sn-xs text-muted-foreground">
            Complete all missions
          </p>
        </div>
        <Award className="w-6 h-6 text-accent flex-shrink-0" />
      </div>
    </div>
  );
}