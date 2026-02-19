'use client';

import { motion } from 'framer-motion';
import { Lock, LogIn, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getCallStatus } from '../progressStorage';
import type { Course, Module } from '../types';
import { useState, useMemo } from 'react';

/** Vertical zig-zag flow — like a winding route on a map; page scrolls to see more */
const PLATFORM_SIZE = 140;
const BUILDING_HEIGHT = 140;
const PLATFORM_HEIGHT = 58;
const TOTAL_NODE_HEIGHT = BUILDING_HEIGHT + 8 + PLATFORM_HEIGHT;
const CENTER_X = 240;
const ZIGZAG_OFFSET = 130;  /* how far left/right from center each step sits */
const START_Y = 180;  /* enough space above first node for "You are here" + Enter */
const VERTICAL_STEP = 280;

// Road theme: colors from globals.css (--hatch-road-*)
const ROAD_THEMES = {
  locked: {
    edge: 'hsl(var(--hatch-road-locked-edge) / 0.6)',
    shoulder: 'hsl(var(--hatch-road-locked-shoulder))',
    surface: 'hsl(var(--hatch-road-locked-surface))',
    centerLine: 'hsl(var(--hatch-road-locked-center))',
    width: 22
  },
  active: {
    edge: 'hsl(var(--hatch-road-edge))',
    shoulder: 'hsl(var(--hatch-road-shoulder))',
    surface: 'hsl(var(--hatch-road-surface))',
    centerLine: 'hsl(var(--hatch-road-center-line) / 0.75)',
    width: 28
  },
  completed: {
    edge: 'hsl(var(--hatch-road-completed-edge))',
    shoulder: 'hsl(var(--hatch-road-completed-shoulder))',
    surface: 'hsl(var(--hatch-road-completed-surface))',
    centerLine: 'hsl(var(--hatch-road-completed-center))',
    width: 28
  }
};

const ROAD_THEMES_DARK = {
  locked: {
    edge: 'hsl(var(--hatch-road-dark-edge))',
    shoulder: 'hsl(var(--hatch-road-dark-shoulder))',
    surface: 'hsl(var(--hatch-road-dark-surface))',
    centerLine: 'hsl(var(--hatch-road-dark-center) / 0.35)',
    width: 22
  },
  active: {
    edge: 'hsl(var(--hatch-road-dark-active-edge))',
    shoulder: 'hsl(var(--hatch-road-dark-active-shoulder))',
    surface: 'hsl(var(--hatch-road-dark-active-surface))',
    centerLine: 'hsl(var(--hatch-road-dark-active-center))',
    width: 28
  },
  completed: {
    edge: 'hsl(var(--hatch-road-dark-cyan-edge))',
    shoulder: 'hsl(var(--hatch-road-dark-cyan-shoulder))',
    surface: 'hsl(var(--hatch-road-dark-cyan-surface))',
    centerLine: 'hsl(var(--hatch-road-completed-center))',
    width: 28
  }
};

const ROAD_EDGE_EXTRA = 6;
const ROAD_SHOULDER_EXTRA = 3;

// Building variants for visual diversity
const BUILDING_VARIANTS = [
  { floors: 2, heightMultiplier: 1 },
  { floors: 3, heightMultiplier: 1.15 },
  { floors: 2, heightMultiplier: 0.95 }
];

/** Zig-zag layout: nodes alternate left and right (even = left, odd = right) for a winding route. */
function getNodePositions(count: number): { x: number; y: number }[] {
  const positions: { x: number; y: number }[] = [];
  for (let i = 0; i < count; i++) {
    const x = i % 2 === 0 ? CENTER_X - ZIGZAG_OFFSET : CENTER_X + ZIGZAG_OFFSET;
    positions.push({ x, y: START_Y + i * VERTICAL_STEP });
  }
  return positions;
}

function getPathBounds(count: number): { width: number; height: number } {
  return {
    width: CENTER_X + ZIGZAG_OFFSET + PLATFORM_SIZE + 60,
    height: START_Y + (count - 1) * VERTICAL_STEP + TOTAL_NODE_HEIGHT + 80,
  };
}

/** Curved road segment between two points — map-like bend (smooth S-curve between zig-zag nodes). */
function roadPath(x0: number, y0: number, x1: number, y1: number): string {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const midY = (y0 + y1) / 2;
  /* Control points for a smooth bend: road curves toward the middle then toward the next node */
  const bend = Math.min(Math.abs(dx) * 0.6, Math.abs(dy) * 0.4);
  const c1x = x0 + (dx > 0 ? bend : -bend);
  const c1y = midY;
  const c2x = x1 - (dx > 0 ? bend : -bend);
  const c2y = midY;
  return `M ${x0} ${y0} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x1} ${y1}`;
}

/** Enhanced 3D building with variant support; in dark mode no purple glow (neutral shadow only). */
function IsometricBuilding({
  unlocked,
  variant = 0,
  isHovered = false,
  isGlowing = false,
  darkMode = false,
}: {
  unlocked: boolean;
  variant?: number;
  isHovered?: boolean;
  isGlowing?: boolean;
  darkMode?: boolean;
}) {
  const v = BUILDING_VARIANTS[variant % BUILDING_VARIANTS.length];
  const stroke = unlocked ? 'hsl(var(--hatch-building-stroke-unlocked))' : 'hsl(var(--hatch-building-stroke-locked))';
  const strokeLight = unlocked ? 'hsl(var(--hatch-primary) / 0.4)' : 'hsl(var(--hatch-building-stroke-locked) / 0.3)';
  const windowGlowActive = isGlowing || (unlocked && isHovered);
  const windowFill = unlocked ? 'hsl(var(--hatch-building-window-unlocked))' : 'hsl(var(--hatch-building-window-locked))';
  const windowGlow = windowGlowActive ? 'hsl(var(--accent) / 0.6)' : unlocked ? 'hsl(var(--accent) / 0.15)' : 'transparent';
  const doorFill = unlocked ? 'hsl(var(--hatch-building-door-unlocked))' : 'hsl(var(--hatch-building-door-locked))';
  const doorHighlight = unlocked ? 'hsl(var(--hatch-building-window-unlocked))' : 'hsl(var(--muted-foreground))';
  const prefix = `${unlocked ? 'unlock' : 'lock'}-${variant}`;

  const shadowFilter = darkMode
    ? (unlocked && (isGlowing || isHovered) ? 'drop-shadow(0 0 16px hsl(var(--hatch-primary) / 0.5)) drop-shadow(0 0 32px hsl(var(--hatch-primary) / 0.25))' : 'none')
    : isGlowing
      ? 'drop-shadow(0 0 20px hsl(var(--hatch-primary) / 0.7)) drop-shadow(0 0 40px hsl(var(--hatch-primary) / 0.4)) drop-shadow(0 8px 24px hsl(var(--foreground) / 0.2))'
      : isHovered
        ? 'drop-shadow(0 12px 24px hsl(var(--hatch-primary) / 0.4)) drop-shadow(0 4px 8px hsl(var(--foreground) / 0.15))'
        : 'drop-shadow(0 8px 16px hsl(var(--foreground) / 0.18)) drop-shadow(0 2px 4px hsl(var(--foreground) / 0.1))';

  // Generate windows based on floor count
  const renderWindows = () => {
    const windows = [];
    for (let floor = 0; floor < v.floors; floor++) {
      const baseY = 36 - floor * 10;
      
      // Left face windows
      windows.push(
        <g key={`left-floor-${floor}`} fill={windowFill} stroke={stroke} strokeWidth="0.35">
          <rect x="11" y={baseY - 14} width="4" height="3" rx="0.5" />
          <rect x="17" y={baseY - 12} width="4" height="3" rx="0.5" />
        </g>
      );
      
      if (windowGlow !== 'transparent') {
        windows.push(
          <g key={`left-glow-${floor}`} fill={windowGlow} className="window-glow">
            <rect x="11.5" y={baseY - 13.5} width="3" height="2" rx="0.3" />
            <rect x="17.5" y={baseY - 11.5} width="3" height="2" rx="0.3" />
          </g>
        );
      }
      
      // Right face windows
      windows.push(
        <g key={`right-floor-${floor}`} fill={windowFill} stroke={strokeLight} strokeWidth="0.35">
          <rect x="29" y={baseY - 14} width="4" height="3" rx="0.5" />
          <rect x="35" y={baseY - 12} width="4" height="3" rx="0.5" />
        </g>
      );
      
      if (windowGlow !== 'transparent') {
        windows.push(
          <g key={`right-glow-${floor}`} fill={windowGlow} className="window-glow">
            <rect x="29.5" y={baseY - 13.5} width="3" height="2" rx="0.3" />
            <rect x="35.5" y={baseY - 11.5} width="3" height="2" rx="0.3" />
          </g>
        );
      }
    }
    return windows;
  };

  return (
    <svg
      width="94"
      height="140"
      viewBox="0 0 52 56"
      fill="none"
      className={darkMode ? 'transition-all duration-300' : 'drop-shadow-xl transition-all duration-300'}
      style={{ filter: shadowFilter }} 
      aria-hidden
    >
      <defs>
        <linearGradient id={`${prefix}-left`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={unlocked ? 'hsl(var(--hatch-building-left-1))' : 'hsl(var(--hatch-building-left-locked-1))'} />
          <stop offset="50%" stopColor={unlocked ? 'hsl(var(--hatch-building-left-2))' : 'hsl(var(--hatch-building-left-locked-2))'} />
          <stop offset="100%" stopColor={unlocked ? 'hsl(var(--hatch-building-left-3))' : 'hsl(var(--hatch-building-left-locked-3))'} />
        </linearGradient>
        <linearGradient id={`${prefix}-right`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={unlocked ? 'hsl(var(--hatch-building-right-1))' : 'hsl(var(--hatch-building-right-locked-1))'} />
          <stop offset="100%" stopColor={unlocked ? 'hsl(var(--hatch-building-right-2))' : 'hsl(var(--hatch-building-right-locked-2))'} />
        </linearGradient>
        <linearGradient id={`${prefix}-roof`} x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor={unlocked ? 'hsl(var(--hatch-building-roof-1))' : 'hsl(var(--hatch-building-roof-locked-1))'} />
          <stop offset="40%" stopColor={unlocked ? 'hsl(var(--hatch-building-roof-2))' : 'hsl(var(--hatch-building-roof-locked-2))'} />
          <stop offset="100%" stopColor={unlocked ? 'hsl(var(--hatch-building-roof-3))' : 'hsl(var(--hatch-building-roof-locked-3))'} />
        </linearGradient>
        {/* Ambient occlusion gradient */}
        <radialGradient id={`${prefix}-shadow`}>
          <stop offset="0%" stopColor="black" stopOpacity="0.2"/>
          <stop offset="100%" stopColor="black" stopOpacity="0"/>
        </radialGradient>
      </defs>
      
      {/* Ground shadow — soft ellipse */}
      <ellipse cx="26" cy="52.5" rx="18" ry="4" fill="var(--hatch-building-shadow)" />
      <ellipse cx="26" cy="52" rx="14" ry="2.5" fill="var(--hatch-building-shadow-deep)" />
      
      {/* Left face (multiple floors) — shadow side */}
      {Array.from({ length: v.floors }, (_, floor) => (
        <path 
          key={`left-${floor}`}
          d={`M8 ${36 - floor * 10} L26 ${48 - floor * 10} L26 ${28 - floor * 10} L8 ${20 - floor * 10} Z`} 
          fill={`url(#${prefix}-left)`} 
          stroke={stroke} 
          strokeWidth="0.5" 
        />
      ))}
      
      {/* Right face (multiple floors) — lit side */}
      {Array.from({ length: v.floors }, (_, floor) => (
        <path 
          key={`right-${floor}`}
          d={`M26 ${28 - floor * 10} L26 ${48 - floor * 10} L44 ${40 - floor * 10} L44 ${20 - floor * 10} Z`} 
          fill={`url(#${prefix}-right)`} 
          stroke={strokeLight} 
          strokeWidth="0.5" 
        />
      ))}
      
      {/* Roof — main surface */}
      <path 
        d={`M26 ${20 - (v.floors - 1) * 10} L26 ${24 - (v.floors - 1) * 10} L44 ${20 - (v.floors - 1) * 10} L44 ${12 - (v.floors - 1) * 10} L26 ${16 - (v.floors - 1) * 10} L8 ${20 - (v.floors - 1) * 10} L8 ${16 - (v.floors - 1) * 10} Z`} 
        fill={`url(#${prefix}-roof)`} 
        stroke={stroke} 
        strokeWidth="0.5" 
      />
      
      {/* Roof ridge highlight (top edge) */}
      <path 
        d={`M26 ${16 - (v.floors - 1) * 10} L44 ${12 - (v.floors - 1) * 10}`} 
        stroke={unlocked ? 'hsl(var(--primary-foreground) / 0.5)' : 'hsl(var(--primary-foreground) / 0.25)'} 
        strokeWidth="0.8" 
        strokeLinecap="round" 
      />
      
      {/* Windows with animated glow */}
      {renderWindows()}
      
      {/* Door — darker fill + small highlight for depth */}
      <path d="M22 46 L26 48 L26 44 L22 42 Z" fill={doorFill} stroke={stroke} strokeWidth="0.5" />
      <path d="M23 45 L23 47" stroke={doorHighlight} strokeWidth="0.4" strokeLinecap="round" opacity={0.8} />
    </svg>
  );
}

/** Enhanced Road Segment with hover effect */
interface RoadSegmentProps {
  from: { x: number; y: number };
  to: { x: number; y: number };
  unlocked: boolean;
  completed: boolean;
  index: number;
  isHovered: boolean;
  darkMode?: boolean;
}

const RoadSegment = ({ from, to, unlocked, completed, index, isHovered, darkMode = false }: RoadSegmentProps) => {
  const pathD = roadPath(from.x, from.y, to.x, to.y);
  const themes = darkMode ? ROAD_THEMES_DARK : ROAD_THEMES;
  const theme = completed ? themes.completed : unlocked ? themes.active : themes.locked;
  const roadW = theme.width;
  const showDashedLine = unlocked && !completed;
  const showSolidCenterLine = completed;

  const isRedPath = unlocked || completed;
  return (
    <g>
      {/* Dark mode: red path glow behind the road (image-style glowing path) */}
      {darkMode && isRedPath && (
        <path
          d={pathD}
          fill="none"
          stroke="hsl(var(--hatch-primary) / 0.35)"
          strokeWidth={roadW + 24}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {/* Hover glow effect */}
      {isHovered && unlocked && (
        <path 
          d={pathD} 
          fill="none" 
          stroke="hsl(var(--hatch-primary) / 0.3)" 
          strokeWidth={roadW + 16} 
          strokeLinecap="round" 
          strokeLinejoin="round"
          className="transition-all duration-300"
        />
      )}
      
      {/* Ambient occlusion at curves */}
      <defs>
        <radialGradient id={`curve-shadow-${index}`}>
          <stop offset="0%" stopColor="black" stopOpacity="0.15"/>
          <stop offset="100%" stopColor="black" stopOpacity="0"/>
        </radialGradient>
      </defs>
      <circle 
        cx={(from.x + to.x) / 2} 
        cy={(from.y + to.y) / 2} 
        r="25" 
        fill={`url(#curve-shadow-${index})`}
      />
      
      {/* Curb / outer edge */}
      <path 
        d={pathD} 
        fill="none" 
        stroke={theme.edge} 
        strokeWidth={roadW + ROAD_EDGE_EXTRA} 
        strokeLinecap="round" 
        strokeLinejoin="round" 
      />
      
      {/* Shoulder band (road-like depth) */}
      <path 
        d={pathD} 
        fill="none" 
        stroke={theme.shoulder} 
        strokeWidth={roadW + ROAD_SHOULDER_EXTRA} 
        strokeLinecap="round" 
        strokeLinejoin="round" 
      />
      
      {/* Main road surface */}
      <path 
        d={pathD} 
        fill="none" 
        stroke={theme.surface} 
        strokeWidth={roadW} 
        strokeLinecap="round" 
        strokeLinejoin="round" 
      />
      
      {/* Center line with animation */}
      {showDashedLine && (
        <path 
          d={pathD} 
          fill="none" 
          stroke={theme.centerLine} 
          strokeWidth={2} 
          strokeDasharray="8 6" 
          strokeLinecap="round" 
          strokeLinejoin="round"
          className="animate-shimmer"
          style={{
            animation: 'shimmer 2s linear infinite'
          }}
        />
      )}
      {showSolidCenterLine && (
        <path 
          d={pathD} 
          fill="none" 
          stroke={theme.centerLine} 
          strokeWidth={2} 
          strokeDasharray="6 6" 
          strokeLinecap="round" 
          strokeLinejoin="round" 
        />
      )}
    </g>
  );
};

export interface LearningPathViewProps {
  course: Course;
  onEnterModule: (moduleId: string) => void;
  /** When set, each step gets id `${stepIdPrefix}-${index}` for scroll-into-view. */
  stepIdPrefix?: string;
  /** Dark mode: deep background, cyan/purple/grey road, dark step cards, pink "You are here". */
  darkMode?: boolean;
  /** When set, the building at this index gets a glow (e.g. after completing previous module, "moving to next building"). */
  highlightBuildingIndex?: number;
}

export function LearningPathView({ course, onEnterModule, stepIdPrefix, darkMode = false, highlightBuildingIndex }: LearningPathViewProps) {
  const { id: courseId, modules } = course;
  const [hoveredModule, setHoveredModule] = useState<number | null>(null);
  
  const positions = useMemo(() => getNodePositions(modules.length), [modules.length]);
  const { width: pathWidth, height: pathHeight } = useMemo(
    () => getPathBounds(modules.length), 
    [modules.length]
  );

  const isUnlocked = (index: number): boolean => {
    if (index <= 0) return true;
    const prevModule = modules[index - 1];
    return getCallStatus(courseId, prevModule.id) === 'success';
  };

  const isCompleted = (index: number): boolean =>
    getCallStatus(courseId, modules[index].id) === 'success';

  const currentStepIndex = useMemo(() => {
    const i = modules.findIndex((m) => getCallStatus(courseId, m.id) !== 'success');
    return i >= 0 ? i : modules.length - 1;
  }, [modules, courseId]);

  return (
    <div className="relative w-full max-w-full" style={{ minHeight: pathHeight }} data-dark={darkMode ? '' : undefined}>
      <style jsx>{`
        @keyframes shimmer {
          0% { stroke-dashoffset: 0; }
          100% { stroke-dashoffset: 50; }
        }
        @keyframes glow {
          0%, 100% { opacity: 0.5; }
          50% { opacity: 1; }
        }
        .window-glow { animation: glow 2s infinite; }
        [data-dark] .window-glow { animation: none; opacity: 0.4; }
      `}</style>
      
      <div className="relative flex flex-col pt-0">
        <div className="relative w-full overflow-visible flex justify-center">
          <div className="relative shrink-0" style={{ width: pathWidth, height: pathHeight }}>
            {/* Road — behind nodes; visible in gaps between steps */}
            <svg
              width={pathWidth}
              height={pathHeight}
              viewBox={`0 0 ${pathWidth} ${pathHeight}`}
              className="absolute left-0 top-0 pointer-events-none z-0"
              aria-hidden
            >
              {positions.length > 1 &&
                positions.slice(0, -1).map((from, i) => {
                  const toIndex = i + 1;
                  const unlocked = isUnlocked(toIndex);
                  const completed = isCompleted(toIndex);
                  const isHovered = hoveredModule === i || hoveredModule === toIndex;
                  
                  return (
                    <RoadSegment
                      key={i}
                      from={from}
                      to={positions[toIndex]}
                      unlocked={unlocked}
                      completed={completed}
                      index={i}
                      isHovered={isHovered}
                      darkMode={darkMode}
                    />
                  );
                })}
            </svg>
            
            {/* Buildings and step cards on top */}
            {modules.map((module, index) => {
              const pos = positions[index];
              const unlocked = isUnlocked(index);
              const completed = isCompleted(index);
              const isCurrent = index === currentStepIndex;
              const showYouAreHere = isCurrent && unlocked;
              const isHovered = hoveredModule === index;
              
              return (
                <motion.div
                  key={module.id}
                  id={stepIdPrefix ? `${stepIdPrefix}-${index}` : undefined}
                  className="absolute flex flex-col items-center z-10 bg-transparent"
                  style={{
                    left: pos.x - PLATFORM_SIZE / 2,
                    top: pos.y - TOTAL_NODE_HEIGHT / 2,
                  }}
                  onMouseEnter={() => setHoveredModule(index)}
                  onMouseLeave={() => setHoveredModule(null)}
                >
                  {/* YOU ARE HERE — dark: cream/beige bubble + red text; light: primary gradient */}
                  {showYouAreHere && (
                    <motion.div 
                      className="flex flex-col items-center gap-2 mb-2"
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3 }}
                    >
                      <span
                        className={`rounded-full px-4 py-1.5 text-[11px] font-bold uppercase tracking-wide shadow-lg ${
                          darkMode
                            ? 'bg-accent/25 text-primary border border-primary/30'
                            : 'text-white bg-gradient-to-r from-[hsl(var(--hatch-you-here-light))] to-[hsl(var(--hatch-you-here-light-end))] shadow-primary/30'
                        }`}
                      >
                        You are here
                      </span>
                      <button
                        type="button"
                        onClick={() => onEnterModule(module.id)}
                        className="flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-success-foreground bg-success hover:opacity-90 shadow-md transition-all"
                      >
                        <LogIn className="h-4 w-4" />
                        Enter
                      </button>
                    </motion.div>
                  )}
                  
                  <motion.button
                    type="button"
                    onClick={() => unlocked && onEnterModule(module.id)}
                    disabled={!unlocked}
                    className={`flex flex-col items-center outline-none transition-transform focus:ring-2 focus:ring-[hsl(var(--hatch-focus-ring))] focus:ring-offset-2 disabled:cursor-not-allowed ${
                      darkMode ? 'focus:ring-offset-[hsl(var(--hatch-focus-ring-offset-dark))]' : 'focus:ring-offset-white'
                    }`}
                    whileHover={unlocked ? { scale: 1.05, y: -5 } : undefined}
                    whileTap={unlocked ? { scale: 0.96 } : undefined}
                  >
                    <div className="relative z-10 flex items-center justify-center mb-1" style={{ height: BUILDING_HEIGHT }}>
                      <IsometricBuilding
                        unlocked={unlocked}
                        variant={index}
                        isHovered={isHovered}
                        isGlowing={highlightBuildingIndex === index}
                        darkMode={darkMode}
                      />
                      {!unlocked && (
                        <div
                          className={`absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-md border ${
                            darkMode
                              ? 'bg-background border-accent/50'
                              : 'bg-card border-border'
                          }`}
                          aria-hidden
                        >
                          <Lock className={cn('h-4 w-4', darkMode ? 'text-accent' : 'text-muted-foreground')} />
                        </div>
                      )}
                    </div>
                    
                    {/* Step capsule: dark = black pill + white text (image style); light = card/slate */}
                    <div
                      className={`rounded-full flex flex-row items-center justify-center gap-2 min-w-[200px] px-4 py-2.5 border transition-all ${
                        darkMode
                          ? completed
                            ? 'bg-primary border-primary text-primary-foreground'
                            : unlocked
                              ? 'bg-background border-border text-foreground hover:border-primary/60'
                              : 'bg-background/80 border-border text-muted-foreground'
                          : completed
                            ? 'bg-primary border-primary/50 text-primary-foreground shadow-primary/25'
                            : unlocked
                              ? 'bg-card border-primary/40 text-foreground hover:border-primary/60'
                              : 'bg-muted border-border text-muted-foreground'
                      }`}
                    >
                      {completed && <Check className="h-4 w-4 shrink-0 text-primary-foreground" strokeWidth={2.5} />}
                      <div className="flex flex-col items-center gap-0.5">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            darkMode
                              ? completed ? 'text-primary-foreground/90' : unlocked ? 'text-foreground' : 'text-muted-foreground'
                              : completed ? 'text-primary-foreground/90' : unlocked ? 'text-primary' : 'text-muted-foreground'
                          }`}
                        >
                          STEP {index + 1}
                        </span>
                        <span
                          className={`text-sm font-semibold leading-tight line-clamp-2 text-center max-w-[180px] ${
                            darkMode ? (completed ? '' : 'text-foreground') : ''
                          }`}
                        >
                          {module.title}
                        </span>
                      </div>
                    </div>
                  </motion.button>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}