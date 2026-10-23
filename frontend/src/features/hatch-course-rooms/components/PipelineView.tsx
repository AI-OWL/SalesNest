'use client';

import { Lock, MapPin, Check } from 'lucide-react';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay';
import { cn } from '@/lib/utils';
import { isPipelineModuleComplete } from '../progressStorage';
import type { Course, Module } from '../types';
import { ModulePipelineNodeGraphic } from './ModulePipelineNodeGraphic';
export { IsometricBuilding } from './pipelineBuildings';

/* ─── constants ─────────────────────────────────────────────────────────── */
const VERTICAL_GAP_DESKTOP = 240;
const VERTICAL_GAP_MOBILE  = 160;
const BUILDING_SIZE_DESKTOP = 100;
const BUILDING_SIZE_MOBILE  = 68;
const BUILDING_RENDER_H_MULTIPLIER = 1.2;

/* ─── types ─────────────────────────────────────────────────────────────── */
export interface PipelineViewProps {
  course: Course;
  onEnterModule: (moduleId: string) => void;
  onModuleSelect?: (module: Module) => void;
  darkMode?: boolean;
  unlockAllModules?: boolean;
}

/* ─── status colors ─────────────────────────────────────────────────────── */
const STATUS = {
  completed: { accent: '#22c55e', soft: 'rgba(34,197,94,0.08)', border: 'rgba(34,197,94,0.22)', label: '#22c55e', pill: { bg: 'rgba(34,197,94,0.12)', border: 'rgba(34,197,94,0.25)', color: '#22c55e', text: '✓ Done' } },
  active:    { accent: '#2dd4bf', soft: 'rgba(45,212,191,0.08)', border: 'rgba(45,212,191,0.28)', label: 'rgba(45,212,191,0.9)', pill: { bg: 'rgba(45,212,191,0.12)', border: 'rgba(45,212,191,0.3)', color: '#2dd4bf', text: 'You are here →' } },
  locked:    { accent: 'rgba(255,255,255,0.15)', soft: 'rgba(255,255,255,0.01)', border: 'rgba(255,255,255,0.06)', label: 'rgba(255,255,255,0.25)', pill: null },
};

const STATUS_LIGHT_LOCKED = {
  soft: 'hsl(var(--muted) / 0.45)',
  border: 'hsl(var(--border))',
  label: 'hsl(var(--muted-foreground))',
} as const;

export function PipelineView({
  course,
  onEnterModule,
  darkMode = false,
  unlockAllModules = false,
}: PipelineViewProps) {
  const isMobile = useIsMobile();
  const { id: courseId, modules } = course;

  const currentIndex = modules.findIndex((m) => !isPipelineModuleComplete(courseId, m));
  const currentModuleIndex = currentIndex >= 0 ? currentIndex : modules.length - 1;

  const isCompleted = (i: number) => isPipelineModuleComplete(courseId, modules[i]);
  const isLocked    = (i: number) => unlockAllModules ? false : i > 0 && !isCompleted(i - 1);
  const isActive    = (i: number) => unlockAllModules ? false : i === currentModuleIndex && !isCompleted(i);

  const VERTICAL_GAP   = isMobile ? VERTICAL_GAP_MOBILE  : VERTICAL_GAP_DESKTOP;
  const BUILDING_SIZE  = isMobile ? BUILDING_SIZE_MOBILE  : BUILDING_SIZE_DESKTOP;
  const BUILDING_RENDER_H = BUILDING_SIZE * BUILDING_RENDER_H_MULTIPLIER;

  const MODULE_TOP_OFFSET  = isMobile ? 24 : 40;
  const getModuleTop       = (i: number) => MODULE_TOP_OFFSET + i * VERTICAL_GAP;
  const getBuildingCenterY = (i: number) => getModuleTop(i) + BUILDING_RENDER_H / 2;
  const getNodeX           = (i: number) => isMobile ? 50 : i % 2 === 0 ? 22 : 78;

  const totalHeight = MODULE_TOP_OFFSET + modules.length * VERTICAL_GAP + 80;
  const nodeWidth   = isMobile ? 200 : 240;

  const roadVar = (status: 'completed' | 'active' | 'locked') => `hsl(var(--pipeline-road-${status}))`;

  return (
    <div className={cn(darkMode && 'dark')}>
      <div className="relative mx-auto w-full overflow-visible px-1 py-3 sm:px-2 sm:py-5">

        {/* ── Road SVG ── */}
        <svg
          className="absolute inset-0 pointer-events-none w-full"
          style={{ height: totalHeight }}
          viewBox={`0 0 1000 ${totalHeight}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            {darkMode && (
              <filter id="roadGlowSoft" x="-15%" y="-15%" width="130%" height="130%">
                <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            )}
          </defs>

          {modules.slice(0, -1).map((module, index) => {
            const sx   = (getNodeX(index)     / 100) * 1000;
            const sy   = getBuildingCenterY(index);
            const ex   = (getNodeX(index + 1) / 100) * 1000;
            const ey   = getBuildingCenterY(index + 1);
            const midY = (sy + ey) / 2;
            const pathD = `M ${sx} ${sy} C ${sx} ${midY}, ${ex} ${midY}, ${ex} ${ey}`;

            const completed     = isCompleted(index);
            const nextCompleted = isCompleted(index + 1);
            const active        = isActive(index);
            const nextActive    = isActive(index + 1);
            const segCompleted  = completed && (nextCompleted || nextActive);
            const segActive     = active || nextActive;
            const segLive       = unlockAllModules || segCompleted || segActive;
            const segStatus: 'completed' | 'active' | 'locked' = segCompleted ? 'completed' : segActive ? 'active' : 'locked';
            const color         = roadVar(segStatus);

            const thickOpacity = !segLive ? 0.06 : darkMode ? (segCompleted ? 0.18 : segActive ? 0.1 : 0.08) : 0.2;
            const coreOpacity  = !segLive ? (darkMode ? 0.28 : 0.2) : darkMode ? (segCompleted ? 0.85 : segActive ? 0.75 : 0.55) : 0.9;
            const useSoftGlow  = darkMode && segLive && segCompleted;

            return (
              <g key={module.id}>
                <path d={pathD} fill="none" stroke="hsl(var(--pipeline-road-shadow))" strokeWidth="28" strokeLinecap="round" transform="translate(3,5)" style={{ strokeOpacity: 'var(--pipeline-road-shadow-opacity)' }} />
                <path d={pathD} fill="none" stroke={color} strokeWidth="22" strokeLinecap="round" opacity={thickOpacity} filter={useSoftGlow ? 'url(#roadGlowSoft)' : undefined} />
                <path d={pathD} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" opacity={coreOpacity} strokeDasharray={!segLive ? '14 10' : 'none'} />
                {segLive && (
                  <path d={pathD} fill="none" stroke="hsl(var(--pipeline-road-lane))" strokeWidth="2" strokeLinecap="round" strokeDasharray="10 16" style={{ strokeOpacity: 'var(--pipeline-road-lane-opacity)' }} />
                )}
              </g>
            );
          })}
        </svg>

        {/* ── Module Nodes ── */}
        <div className="relative" style={{ minHeight: totalHeight }}>
          {modules.map((module, index) => {
            const completed = isCompleted(index);
            const locked    = isLocked(index);
            const active    = isActive(index);
            const unlocked  = !locked;
            const variant   = completed ? 'completed' : (unlockAllModules || active) ? 'active' : 'locked';
            const nodeX     = getNodeX(index);
            const statusKey = completed ? 'completed' : active ? 'active' : 'locked';
            const st = STATUS[statusKey];
            const lightLocked = !darkMode && locked;
            const cardBg = lightLocked ? STATUS_LIGHT_LOCKED.soft : st.soft;
            const cardBorder = lightLocked ? STATUS_LIGHT_LOCKED.border : st.border;
            const labelColor = lightLocked ? STATUS_LIGHT_LOCKED.label : st.label;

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
                {/* Car button */}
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
                    style={active ? { filter: 'drop-shadow(0 0 8px rgba(45,212,191,0.4))' } : undefined}
                  >
                    <ModulePipelineNodeGraphic variant={variant} size={BUILDING_SIZE} index={index} />
                    {/* Status badge on car */}
                    <div
                      className={cn(
                        'absolute -top-1 right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 shadow-lg sm:h-10 sm:w-10 sm:border-[3px]',
                        darkMode ? 'border-border' : 'border-white',
                        locked ? 'bg-muted' : completed ? 'bg-success' : 'bg-hatchFlow-accent',
                        active && 'ring-2 ring-hatchFlow-accent/35 ring-offset-2 ring-offset-background',
                      )}
                    >
                      {locked && !unlockAllModules && <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />}
                      {completed && <Check className="w-4 h-4 sm:w-5 sm:h-5 text-white stroke-[3]" />}
                      {(active || (!locked && !completed && (active || unlockAllModules))) && (
                        <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-white stroke-[2.5]" aria-hidden />
                      )}
                    </div>
                  </button>
                </div>

                {/* Module info card */}
                <div
                  className="w-full text-left transition-all"
                  style={{
                    background: cardBg,
                    border: `1px solid ${cardBorder}`,
                    borderRadius: 12,
                    padding: '10px 12px',
                    marginTop: 4,
                    opacity: locked ? 0.55 : 1,
                  }}
                >
                  {/* Module number */}
                  <p
                    className="mb-1 text-[9px] font-black uppercase tracking-[0.16em]"
                    style={{ color: labelColor }}
                  >
                    Module {index + 1}
                  </p>

                  {/* Module title */}
                  <h3
                    className={cn(
                      'line-clamp-2 text-sm font-bold leading-snug',
                      locked ? 'text-muted-foreground' : 'text-foreground dark:text-white',
                    )}
                  >
                    {formatLibraryCourseTitle(module.title)}
                  </h3>

                  {/* Block count */}
                  {module.blocks.length > 0 && (
                    <p className="mt-1 text-sn-xs text-muted-foreground">
                      {module.blocks.length} block{module.blocks.length !== 1 ? 's' : ''}
                    </p>
                  )}

                  {/* Status pill */}
                  {st.pill && (
                    <div className="mt-2">
                      <span
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wide"
                        style={{
                          background: st.pill.bg,
                          border: `1px solid ${st.pill.border}`,
                          color: st.pill.color,
                        }}
                      >
                        {st.pill.text}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

      </div>
    </div>
  );
}