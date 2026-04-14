'use client';

import { Lock, MapPin, Check } from 'lucide-react';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';
import { getCallStatus } from '../progressStorage';
import type { Course, Module } from '../types';

import { ModulePipelineNodeGraphic } from './ModulePipelineNodeGraphic';
export { IsometricBuilding } from './pipelineBuildings';

/* ─────────────────────────────────────────────
   CONSTANTS
   ───────────────────────────────────────────── */
const VERTICAL_GAP_DESKTOP = 240;
const VERTICAL_GAP_MOBILE  = 160;
const BUILDING_SIZE_DESKTOP = 100;
const BUILDING_SIZE_MOBILE  = 68;
const BUILDING_RENDER_H_MULTIPLIER = 1.2;

/* ─────────────────────────────────────────────
   MAIN EXPORT: PipelineView
   Same zigzag road layout for light and dark; only colors/theming differ.
   ───────────────────────────────────────────── */
export interface PipelineViewProps {
  course: Course;
  onEnterModule: (moduleId: string) => void;
  onModuleSelect?: (module: Module) => void;
  darkMode?: boolean;
  /** When true (e.g. course-rooms demo), every module is clickable and the path is fully lit. */
  unlockAllModules?: boolean;
}

export function PipelineView({
  course,
  onEnterModule,
  darkMode = false,
  unlockAllModules = false,
}: PipelineViewProps) {
  const isMobile = useIsMobile();
  const { id: courseId, modules } = course;

  const currentIndex = modules.findIndex((m) => getCallStatus(courseId, m.id) !== 'success');
  const currentModuleIndex = currentIndex >= 0 ? currentIndex : modules.length - 1;

  const isCompleted = (i: number) => getCallStatus(courseId, modules[i].id) === 'success';
  const isLocked = (i: number) =>
    unlockAllModules ? false : i > 0 && !isCompleted(i - 1);
  const isActive = (i: number) =>
    unlockAllModules ? false : i === currentModuleIndex && !isCompleted(i);

  /* ── Same zigzag road for both modes; darkMode only affects colors ── */
  const VERTICAL_GAP  = isMobile ? VERTICAL_GAP_MOBILE  : VERTICAL_GAP_DESKTOP;
  const BUILDING_SIZE = isMobile ? BUILDING_SIZE_MOBILE  : BUILDING_SIZE_DESKTOP;
  const BUILDING_RENDER_H = BUILDING_SIZE * BUILDING_RENDER_H_MULTIPLIER;

  const MODULE_TOP_OFFSET = isMobile ? 24 : 40;
  const getModuleTop      = (index: number) => MODULE_TOP_OFFSET + index * VERTICAL_GAP;
  const getBuildingCenterY = (index: number) => getModuleTop(index) + BUILDING_RENDER_H / 2;
  const getNodeX           = (index: number) => isMobile ? 50 : index % 2 === 0 ? 22 : 78;

  const totalHeight = MODULE_TOP_OFFSET + modules.length * VERTICAL_GAP + 80;
  const nodeWidth   = isMobile ? 200 : 240;

  const roadVar = (status: 'completed' | 'active' | 'locked') => `hsl(var(--pipeline-road-${status}))`;
  const textPrimary = 'text-foreground';
  const textLocked  = 'text-muted-foreground';
  const textMuted   = 'text-muted-foreground';

  return (
    <div className={cn(darkMode && 'dark')}>
      <div className="relative mx-auto w-full overflow-visible px-1 py-3 sm:px-2 sm:py-5">
      <svg
        className="absolute inset-0 pointer-events-none w-full"
        style={{ height: totalHeight }}
        viewBox={`0 0 1000 ${totalHeight}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          {/* Subtle glow only for completed segments in dark mode (avoids harsh “neon” on active red) */}
          {darkMode && (
            <filter id="roadGlowSoft" x="-15%" y="-15%" width="130%" height="130%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          )}
        </defs>
        {modules.slice(0, -1).map((module, index) => {
          const sx = (getNodeX(index)     / 100) * 1000;
          const sy = getBuildingCenterY(index);
          const ex = (getNodeX(index + 1) / 100) * 1000;
          const ey = getBuildingCenterY(index + 1);
          const midY = (sy + ey) / 2;
          const pathD = `M ${sx} ${sy} C ${sx} ${midY}, ${ex} ${midY}, ${ex} ${ey}`;

          const completed    = isCompleted(index);
          const nextCompleted = isCompleted(index + 1);
          const active       = isActive(index);
          const nextActive   = isActive(index + 1);
          const segCompleted = completed && (nextCompleted || nextActive);
          const segActive    = active || nextActive;
          const segLive      = unlockAllModules || segCompleted || segActive;
          const segStatus: 'completed' | 'active' | 'locked' = segCompleted ? 'completed' : segActive ? 'active' : 'locked';
          const color = roadVar(segStatus);
          const thickOpacity = !segLive ? 0.06 : darkMode ? (segCompleted ? 0.14 : segActive ? 0.1 : 0.08) : 0.2;
          const coreOpacity = !segLive ? (darkMode ? 0.28 : 0.2) : darkMode ? (segCompleted ? 0.82 : segActive ? 0.72 : 0.55) : 0.9;
          const useSoftGlow = darkMode && segLive && segCompleted;

          return (
            <g key={module.id}>
              <path d={pathD} fill="none" stroke="hsl(var(--pipeline-road-shadow))" strokeWidth="28" strokeLinecap="round" transform="translate(3,5)" style={{ strokeOpacity: 'var(--pipeline-road-shadow-opacity)' }} />
              <path
                d={pathD}
                fill="none"
                stroke={color}
                strokeWidth="22"
                strokeLinecap="round"
                opacity={thickOpacity}
                filter={useSoftGlow ? 'url(#roadGlowSoft)' : undefined}
              />
              <path
                d={pathD}
                fill="none"
                stroke={color}
                strokeWidth="8"
                strokeLinecap="round"
                opacity={coreOpacity}
                strokeDasharray={!segLive ? '14 10' : 'none'}
              />
              {segLive && (
                <path
                  d={pathD}
                  fill="none"
                  stroke="hsl(var(--pipeline-road-lane))"
                  strokeWidth="2"
                  strokeLinecap="round"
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
          const locked    = isLocked(index);
          const active    = isActive(index);
          const unlocked  = !locked;
          const variant = completed
            ? 'completed'
            : unlockAllModules || active
              ? 'active'
              : 'locked';
          const nodeX     = getNodeX(index);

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
              <div className="relative mb-2">
                <button
                  type="button"
                  onClick={() => (unlocked || unlockAllModules) && onEnterModule(module.id)}
                  disabled={!unlocked && !unlockAllModules}
                  className={cn(
                    'relative transition-all duration-300',
                    unlocked || unlockAllModules
                      ? 'cursor-pointer hover:-translate-y-1 hover:scale-105'
                      : 'cursor-not-allowed opacity-[0.62] dark:opacity-[0.7]',
                  )}
                >
                  <ModulePipelineNodeGraphic variant={variant} size={BUILDING_SIZE} index={index} />
                  <div
                    className={cn(
                      'absolute -top-1 right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 shadow-lg sm:h-10 sm:w-10 sm:border-[3px]',
                      darkMode ? 'border-border' : 'border-white',
                      locked ? 'bg-muted' : completed ? 'bg-success' : 'bg-hatchFlow-accent',
                      active && 'ring-2 ring-hatchFlow-accent/35 ring-offset-2 ring-offset-background',
                    )}
                  >
                    {locked && !unlockAllModules && (
                      <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
                    )}
                    {completed && <Check className="w-4 h-4 sm:w-5 sm:h-5 text-white stroke-[3]" />}
                    {active && (
                      <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-white stroke-[2.5]" aria-hidden />
                    )}
                    {!locked && !completed && !active && unlockAllModules && (
                      <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-white stroke-[2.5] opacity-90" aria-hidden />
                    )}
                  </div>
                </button>
              </div>

              <div className="text-center mt-1">
                {active && !unlockAllModules && (
                  <span
                    className={cn(
                      'mb-2.5 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold',
                      darkMode
                        ? 'border-teal-400/40 bg-teal-500/15 text-teal-100'
                        : 'border-hatchFlow-accent/30 bg-hatchFlow-accent/12 text-hatchFlow-accent',
                    )}
                  >
                    <span className="text-sm" aria-hidden>
                      👉
                    </span>
                    You are here
                  </span>
                )}
                <span
                  className={cn(
                    'mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] sm:text-[11px]',
                    locked && darkMode ? 'text-foreground/50' : textMuted,
                  )}
                >
                  Module {index + 1}
                </span>
                <h3
                  className={cn(
                    'line-clamp-2 text-sm font-bold leading-snug sm:text-base',
                    locked
                      ? darkMode
                        ? 'text-foreground/80'
                        : textLocked
                      : textPrimary,
                  )}
                >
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