'use client';

import { Lock, Zap, Check } from 'lucide-react';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { getCallStatus } from '../progressStorage';
import type { Course, Module } from '../types';

/* ─────────────────────────────────────────────
   ISOMETRIC BUILDING — larger, more detailed
   ───────────────────────────────────────────── */
function IsometricBuilding({
  variant,
  size = 100,
  darkMode = false,
}: {
  variant: 'completed' | 'active' | 'locked';
  size?: number;
  darkMode?: boolean;
}) {
  const isActive = variant === 'active';
  const isCompleted = variant === 'completed';

  const c = isCompleted
    ? {
        front: '#059669', side: '#047857', roof: '#10b981',
        roofHighlight: '#34d399',
        win: 'rgba(255,255,255,0.45)', winLit: 'rgba(52,211,153,0.3)',
        door: '#047857', accent: '#34d399',
        platform: 'rgba(5,150,105,0.25)',
        glow: darkMode ? 'rgba(16,185,129,0.15)' : 'none',
      }
    : isActive
      ? {
          front: '#6d28d9', side: '#5b21b6', roof: '#7c3aed',
          roofHighlight: '#a78bfa',
          win: 'rgba(255,255,255,0.5)', winLit: 'rgba(167,139,250,0.35)',
          door: '#4c1d95', accent: '#a78bfa',
          platform: 'rgba(109,40,217,0.25)',
          glow: darkMode ? 'rgba(139,92,246,0.2)' : 'none',
        }
      : {
          front: darkMode ? '#3d4455' : '#b0b8c4',
          side: darkMode ? '#2e3440' : '#8b95a5',
          roof: darkMode ? '#4a5268' : '#cdd5de',
          roofHighlight: darkMode ? '#5a6278' : '#dde3ea',
          win: darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.18)',
          winLit: 'transparent',
          door: darkMode ? '#2e3440' : '#8b95a5',
          accent: darkMode ? '#5a6278' : '#e2e8f0',
          platform: darkMode ? 'rgba(80,90,110,0.15)' : 'rgba(140,150,165,0.12)',
          glow: 'none',
        };

  return (
    <svg
      width={size}
      height={size * 1.2}
      viewBox="0 0 100 120"
      fill="none"
      aria-hidden
    >
      {/* Ambient glow (dark mode, active/completed) */}
      {c.glow !== 'none' && (
        <ellipse cx="48" cy="110" rx="48" ry="14" fill={c.glow} />
      )}

      {/* Ground shadow */}
      <ellipse cx="48" cy="113" rx="36" ry="5" fill="rgba(0,0,0,0.15)" />
      {/* Base platform */}
      <ellipse cx="48" cy="110" rx="40" ry="8" fill={c.platform} />

      {/* Front face */}
      <rect x="10" y="22" width="56" height="84" rx="3" fill={c.front} />
      {/* Front face highlight strip */}
      <rect x="10" y="22" width="4" height="84" rx="1" fill="white" opacity="0.06" />

      {/* Side face */}
      <path d="M66 22 L84 12 L84 98 L66 106 Z" fill={c.side} />

      {/* Roof */}
      <path d="M8 22 L28 10 L84 10 L66 22 Z" fill={c.roof} />
      <path d="M8 22 L28 10 L56 10 L38 22 Z" fill={c.roofHighlight} opacity="0.2" />

      {/* Front windows: 3 cols × 5 rows */}
      {[30, 44, 58, 72, 86].map((y) => (
        <g key={y}>
          <rect x="16" y={y} width="12" height="9" rx="1.5" fill={c.win} />
          <rect x="34" y={y} width="12" height="9" rx="1.5" fill={c.win} />
          <rect x="52" y={y} width="9" height="9" rx="1.5" fill={c.win} />
        </g>
      ))}

      {/* Randomly lit windows for active/completed */}
      {(isActive || isCompleted) && (
        <>
          <rect x="16" y="44" width="12" height="9" rx="1.5" fill={c.winLit} />
          <rect x="34" y="72" width="12" height="9" rx="1.5" fill={c.winLit} />
          <rect x="52" y="30" width="9" height="9" rx="1.5" fill={c.winLit} />
          <rect x="16" y="86" width="12" height="9" rx="1.5" fill={c.winLit} />
        </>
      )}

      {/* Side windows */}
      {[30, 44, 58, 72].map((y) => (
        <rect key={`s${y}`} x="70" y={y - 4} width="8" height="8" rx="1" fill={c.win} opacity="0.4" />
      ))}

      {/* Door */}
      <rect x="32" y="92" width="14" height="14" rx="2" fill={c.door} />
      <rect x="32" y="92" width="14" height="14" rx="2" fill="black" opacity="0.12" />
      {/* Door handle */}
      <circle cx="43" cy="100" r="1.5" fill="rgba(255,255,255,0.3)" />

      {/* Antenna */}
      <rect x="44" y="3" width="2" height="9" rx="1" fill={c.accent} />
      <circle cx="45" cy="2" r="2.5" fill={c.accent} />
    </svg>
  );
}

/* ─────────────────────────────────────────────
   PIPELINE VIEW — responsive: single column on mobile, zigzag on desktop
   ───────────────────────────────────────────── */
const VERTICAL_GAP_DESKTOP = 240;
const VERTICAL_GAP_MOBILE = 160;
const BUILDING_SIZE_DESKTOP = 100;
const BUILDING_SIZE_MOBILE = 68;
const BUILDING_RENDER_H_MULTIPLIER = 1.2;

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

  /* Road colors */
  const roadColors = {
    completed: darkMode ? '#34d399' : '#10b981',
    active: darkMode ? '#a78bfa' : '#8b5cf6',
    locked: darkMode ? '#2a3040' : '#d1d5db',
    shadow: darkMode ? 'rgba(0,0,0,0.4)' : 'rgba(0,0,0,0.06)',
    lane: darkMode ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.5)',
  };

  const textPrimary = darkMode ? 'text-white' : 'text-slate-800';
  const textLocked = darkMode ? 'text-slate-600' : 'text-slate-400';
  const textMuted = darkMode ? 'text-slate-500' : 'text-slate-400';

  return (
    <div className="relative w-full mx-auto overflow-visible py-2 sm:py-4 px-1 sm:px-0">
      {/* SVG Road */}
      <svg
        className="absolute inset-0 pointer-events-none w-full"
        style={{ height: totalHeight }}
        viewBox={`0 0 1000 ${totalHeight}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          {/* Glow filter for dark mode active/completed roads */}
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

          // S-curve
          const midY = (sy + ey) / 2;
          const pathD = `M ${sx} ${sy} C ${sx} ${midY}, ${ex} ${midY}, ${ex} ${ey}`;

          const completed = isCompleted(index);
          const nextCompleted = isCompleted(index + 1);
          const active = isActive(index);
          const nextActive = isActive(index + 1);

          const segCompleted = completed && (nextCompleted || nextActive);
          const segActive = active || nextActive;
          const segLive = segCompleted || segActive;

          const color = segCompleted
            ? roadColors.completed
            : segActive
              ? roadColors.active
              : roadColors.locked;

          return (
            <g key={module.id}>
              {/* Road shadow */}
              <path
                d={pathD} fill="none"
                stroke={roadColors.shadow} strokeWidth="28"
                strokeLinecap="round" transform="translate(3, 5)"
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
                  stroke={roadColors.lane} strokeWidth="2"
                  strokeLinecap="round" strokeDasharray="10 16"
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
                  <IsometricBuilding variant={variant} size={BUILDING_SIZE} darkMode={darkMode} />
                  {/* Status badge */}
                  <div
                    className={`absolute -top-1 right-1 w-8 h-8 sm:w-10 sm:h-10 rounded-full border-2 sm:border-[3px] flex items-center justify-center shadow-lg ${
                      darkMode ? 'border-[#1a1d2e]' : 'border-white'
                    } ${
                      locked
                        ? darkMode ? 'bg-slate-600' : 'bg-slate-400'
                        : completed
                          ? 'bg-emerald-500'
                          : 'bg-violet-600'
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
                  <span className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold mb-2.5 ${
                    darkMode
                      ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30'
                      : 'bg-violet-100 text-violet-700'
                  }`}>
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
  );
}