'use client';

import { Lock, Zap, Check } from 'lucide-react';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';
import { IsometricBuilding } from '@/components/IsometricBuilding';
import { getCallStatus } from '../progressStorage';
import type { Course, Module } from '../types';

/* ─────────────────────────────────────────────
   CONSTANTS
   ───────────────────────────────────────────── */
const VERTICAL_GAP_DESKTOP = 240;
const VERTICAL_GAP_MOBILE = 160;
const BUILDING_SIZE_DESKTOP = 100;
const BUILDING_SIZE_MOBILE = 68;
const BUILDING_RENDER_H_MULTIPLIER = 1.2;

/* ─────────────────────────────────────────────
   PIPELINE VIEW — responsive: single column on mobile, zigzag on desktop
   ───────────────────────────────────────────── */
export interface PipelineViewProps {
  course: Course;
  onEnterModule: (moduleId: string) => void;
  onModuleSelect?: (module: Module) => void;
  darkMode?: boolean;
}

export function PipelineView({ course, onEnterModule, darkMode = false }: PipelineViewProps) {
  const isMobile = useIsMobile();
  const { id: courseId, modules } = course;

  const currentIndex = modules.findIndex(
    (m) => getCallStatus(courseId, m.id) !== 'success',
  );
  const currentModuleIndex = currentIndex >= 0 ? currentIndex : modules.length - 1;

  const isCompleted = (i: number) => getCallStatus(courseId, modules[i].id) === 'success';
  const isLocked = (i: number) => i > 0 && !isCompleted(i - 1);
  const isActive = (i: number) => i === currentModuleIndex && !isCompleted(i);

  const VERTICAL_GAP = isMobile ? VERTICAL_GAP_MOBILE : VERTICAL_GAP_DESKTOP;
  const BUILDING_SIZE = isMobile ? BUILDING_SIZE_MOBILE : BUILDING_SIZE_DESKTOP;
  const BUILDING_RENDER_H = BUILDING_SIZE * BUILDING_RENDER_H_MULTIPLIER;

  const MODULE_TOP_OFFSET = isMobile ? 24 : 40;
  const getModuleTop = (index: number) => MODULE_TOP_OFFSET + index * VERTICAL_GAP;
  const getBuildingCenterY = (index: number) => getModuleTop(index) + BUILDING_RENDER_H / 2;
  const getNodeX = (index: number) => (isMobile ? 50 : index % 2 === 0 ? 22 : 78);

  const totalHeight = MODULE_TOP_OFFSET + modules.length * VERTICAL_GAP + 80;
  const nodeWidth = isMobile ? 200 : 240;

  const roadVar = (status: 'completed' | 'active' | 'locked') => `hsl(var(--pipeline-road-${status}))`;
  const textPrimary = 'text-foreground';
  const textLocked = 'text-muted-foreground opacity-60';
  const textMuted = 'text-muted-foreground';

  return (
    <div className={cn(darkMode && 'dark')}>
      <div className="relative w-full mx-auto overflow-visible py-2 sm:py-4 px-1 sm:px-0">
        {/* SVG Road */}
        <svg
          className="absolute inset-0 pointer-events-none w-full"
          style={{ height: totalHeight }}
          viewBox={`0 0 1000 ${totalHeight}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            {darkMode && (
              <filter id="roadGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            )}
          </defs>

          {modules.slice(0, -1).map((module, index) => {
            const sx = (getNodeX(index) / 100) * 1000;
            const sy = getBuildingCenterY(index);
            const ex = (getNodeX(index + 1) / 100) * 1000;
            const ey = getBuildingCenterY(index + 1);
            const midY = (sy + ey) / 2;
            const pathD = `M ${sx} ${sy} C ${sx} ${midY}, ${ex} ${midY}, ${ex} ${ey}`;

            const completed = isCompleted(index);
            const nextCompleted = isCompleted(index + 1);
            const active = isActive(index);
            const nextActive = isActive(index + 1);

            const segCompleted = completed && (nextCompleted || nextActive);
            const segActive = active || nextActive;
            const segLive = segCompleted || segActive;

            const segStatus: 'completed' | 'active' | 'locked' = segCompleted
              ? 'completed'
              : segActive
                ? 'active'
                : 'locked';
            const color = roadVar(segStatus);

            return (
              <g key={module.id}>
                {/* Road shadow */}
                <path
                  d={pathD} fill="none"
                  stroke="hsl(var(--pipeline-road-shadow))"
                  strokeWidth="28" strokeLinecap="round"
                  transform="translate(3, 5)"
                  style={{ strokeOpacity: 'var(--pipeline-road-shadow-opacity)' }}
                />
                {/* Road bed */}
                <path
                  d={pathD} fill="none"
                  stroke={color} strokeWidth="22"
                  strokeLinecap="round"
                  opacity={segLive ? 0.2 : 0.06}
                  filter={segLive && darkMode ? 'url(#roadGlow)' : undefined}
                />
                {/* Road surface */}
                <path
                  d={pathD} fill="none"
                  stroke={color} strokeWidth="8"
                  strokeLinecap="round"
                  opacity={segLive ? 0.9 : 0.2}
                  strokeDasharray={!segLive ? '14 10' : 'none'}
                />
                {/* Lane markings */}
                {segLive && (
                  <path
                    d={pathD} fill="none"
                    stroke="hsl(var(--pipeline-road-lane))"
                    strokeWidth="2" strokeLinecap="round"
                    strokeDasharray="10 16"
                    style={{ strokeOpacity: 'var(--pipeline-road-lane-opacity)' }}
                  />
                )}
              </g>
            );
          })}
        </svg>

        {/* Module Nodes */}
        <div className="relative" style={{ minHeight: totalHeight }}>
          {modules.map((module, index) => {
            const completed = isCompleted(index);
            const locked = isLocked(index);
            const active = isActive(index);
            const unlocked = !locked;
            const variant = completed ? 'completed' : active ? 'active' : 'locked';
            const nodeX = getNodeX(index);

            return (
              <div
                key={module.id}
                id={`pipeline-node-${index}`}
                className="absolute flex flex-col items-center"
                style={{
                  left: `${nodeX}%`,
                  top: `${getModuleTop(index)}px`,
                  transform: 'translateX(-50%)',
                  zIndex: 10,
                  width: nodeWidth,
                  maxWidth: '100%',
                }}
              >
                {/* Building + badge */}
                <div className="relative mb-2">
                  <button
                    type="button"
                    onClick={() => unlocked && onEnterModule(module.id)}
                    disabled={!unlocked}
                    className={`relative transition-all duration-300 ${
                      unlocked
                        ? 'hover:scale-105 hover:-translate-y-1 cursor-pointer'
                        : 'cursor-not-allowed opacity-40'
                    }`}
                  >
                    <IsometricBuilding variant={variant} size={BUILDING_SIZE} />
                    {/* Status badge */}
                    <div
                      className={`absolute -top-1 right-1 w-8 h-8 sm:w-10 sm:h-10 rounded-full border-2 sm:border-[3px] flex items-center justify-center shadow-lg border-background ${
                        locked
                          ? 'bg-muted-foreground/60'
                          : completed
                            ? 'bg-success'
                            : 'bg-primary'
                      } ${active ? 'animate-pulse' : ''}`}
                    >
                      {locked && <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />}
                      {completed && <Check className="w-4 h-4 sm:w-5 sm:h-5 text-white stroke-[3]" />}
                      {active && <Zap className="w-4 h-4 sm:w-5 sm:h-5 text-white fill-white" />}
                    </div>
                  </button>
                </div>

                {/* Label */}
                <div className="text-center mt-1">
                  {active && (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold mb-2.5
                      bg-primary/10 text-primary border border-primary/20">
                      <span className="text-sm">👉</span> You are here
                    </span>
                  )}
                  <span className={`block text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.14em] mb-1 ${textMuted}`}>
                    Module {index + 1}
                  </span>
                  <h3 className={`text-sm sm:text-base font-bold leading-snug line-clamp-2 ${locked ? textLocked : textPrimary}`}>
                    {module.title}
                  </h3>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
