'use client';

import React from 'react';
import { Target, Clock, ChevronRight } from 'lucide-react';

/** Design system: frosted glass — bg-white/40, backdrop-blur-md, border-white/60, shadow-purple-soft */
export interface Mission {
  id: string;
  title: string;
  description: string;
  progress: number;
  estMinutes: number;
  buildingId?: string;
}

export interface ActiveMissionsListProps {
  missions: Mission[];
  onSelectMission?: (mission: Mission) => void;
  className?: string;
}

export function ActiveMissionsList({
  missions,
  onSelectMission,
  className = '',
}: ActiveMissionsListProps) {
  return (
    <div className={className}>
      <h2
        className="text-sm font-bold uppercase tracking-wider mb-4"
        style={{ color: '#2E1065' }}
      >
        Active Missions
      </h2>
      <ul className="space-y-3">
        {missions.map((mission) => (
          <li key={mission.id}>
            <button
              type="button"
              onClick={() => onSelectMission?.(mission)}
              className="w-full text-left rounded-2xl border border-white/60 bg-white/40 backdrop-blur-md p-4 shadow-[0_25px_50px_-12px_rgba(124,58,237,0.25)] transition-all hover:shadow-[0_25px_50px_-12px_rgba(124,58,237,0.4)] hover:border-white/80"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#A78BFA]/20">
                  <Target className="h-5 w-5 text-[#7C3AED]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[1rem] leading-tight" style={{ color: '#2E1065' }}>
                    {mission.title}
                  </p>
                  <p className="text-sm mt-0.5 opacity-80" style={{ color: '#2E1065' }}>
                    {mission.description}
                  </p>
                  <div className="flex items-center gap-3 mt-2">
                    <span className="inline-flex items-center gap-1 text-xs opacity-70" style={{ color: '#2E1065' }}>
                      <Clock className="h-3.5 w-3.5" />
                      ~{mission.estMinutes} min
                    </span>
                    <span className="text-xs font-medium" style={{ color: '#7C3AED' }}>
                      {mission.progress}%
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 shrink-0 opacity-50" style={{ color: '#2E1065' }} />
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
