'use client';

import { Target, Rocket, MessageSquare, Award, type LucideIcon } from 'lucide-react';
import { getCallStatus } from '../progressStorage';
import type { Course, Module } from '../types';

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

  const cardClass = darkMode
    ? 'bg-gradient-to-br from-indigo-950/50 to-purple-950/50 border-purple-500/30'
    : 'bg-white/90 border-slate-200/80';
  const titleClass = darkMode ? 'text-white' : 'text-slate-900';
  const linkClass = darkMode ? 'text-purple-300 hover:text-purple-200' : 'text-slate-600 hover:text-slate-800';
  const missionCardClass = darkMode
    ? 'bg-black/30 border-purple-500/20 hover:border-purple-500/40'
    : 'bg-slate-50 border-slate-200 hover:border-slate-300';
  const missionTitleClass = darkMode ? 'text-white' : 'text-slate-900';
  const progressBgClass = darkMode ? 'bg-purple-950/50' : 'bg-slate-200';
  const countClass = darkMode ? 'text-purple-300' : 'text-slate-600';
  const iconClass = darkMode ? 'text-purple-300' : 'text-purple-600';
  const bonusClass = darkMode ? 'text-yellow-300' : 'text-yellow-700';
  const bonusSubClass = darkMode ? 'text-yellow-200/70' : 'text-yellow-800/80';

  return (
    <div className={`${cardClass} rounded-2xl border p-6 backdrop-blur-sm`}>
      <div className="flex items-center justify-between mb-6">
        <h3 className={`text-xl font-bold ${titleClass}`}>Today&apos;s Missions</h3>
        <button type="button" className={`${linkClass} text-sm font-medium`}>
          View All
        </button>
      </div>

      <div className="space-y-3 mb-6">
        {missions.map((mission) => {
          const Icon = mission.icon;
          return (
            <button
              key={mission.id}
              type="button"
              onClick={() => onEnterModule?.(mission.id)}
              className={`w-full rounded-xl p-4 border flex items-center gap-3 text-left transition-colors ${missionCardClass}`}
            >
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                  mission.completed ? 'bg-green-500/20 border border-green-500/50' : 'bg-purple-500/20 border border-purple-500/50'
                }`}
              >
                {mission.completed ? (
                  <div className="w-6 h-6 bg-green-500 rounded-full flex items-center justify-center">
                    <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                ) : (
                  <Icon className={`w-5 h-5 ${iconClass}`} />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className={`font-medium mb-1 truncate ${missionTitleClass}`}>{mission.title}</div>
                <div className={`w-full h-2 ${progressBgClass} rounded-full overflow-hidden`}>
                  <div
                    className={`h-full transition-all duration-500 ${mission.completed ? 'bg-green-500' : 'bg-purple-500'}`}
                    style={{ width: `${(mission.progress / mission.total) * 100}%` }}
                  />
                </div>
              </div>

              <div className={`${countClass} text-sm font-medium shrink-0`}>
                {mission.progress}/{mission.total}
              </div>
            </button>
          );
        })}
      </div>

      <div className="bg-gradient-to-r from-yellow-500/20 to-orange-500/20 rounded-xl p-4 border border-yellow-500/30 flex items-center justify-between">
        <div>
          <div className={`${bonusClass} font-bold text-lg`}>Bonus: {bonusXP} XP</div>
          <div className={`${bonusSubClass} text-sm`}>Complete all missions</div>
        </div>
        <Award className={`w-8 h-8 ${darkMode ? 'text-yellow-400' : 'text-yellow-600'} shrink-0`} />
      </div>
    </div>
  );
}
