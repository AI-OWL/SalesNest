'use client';

import { useState, useMemo, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Plus, Trash2, GripVertical, Layers, Check } from 'lucide-react';
import type { Module } from '@/store/hatchCourseStore';

// Layout constants (matching LearningPathView proportions)
const PLATFORM_SIZE = 140;
const BUILDING_HEIGHT = 140;
const PLATFORM_HEIGHT = 58;
const TOTAL_NODE_HEIGHT = BUILDING_HEIGHT + 8 + PLATFORM_HEIGHT;
const CENTER_X = 240;
const ZIGZAG_OFFSET = 130;
const START_Y = 120;
const VERTICAL_STEP = 280;
const ADD_BUTTON_HEIGHT = 48;

// Building variants for visual diversity
const BUILDING_VARIANTS = [
  { floors: 2, heightMultiplier: 1 },
  { floors: 3, heightMultiplier: 1.15 },
  { floors: 2, heightMultiplier: 0.95 },
];

// Status-based colors for admin buildings
const STATUS_COLORS = {
  draft: {
    left1: '220 15% 60%',
    left2: '220 15% 55%',
    left3: '220 15% 50%',
    right1: '220 15% 65%',
    right2: '220 15% 55%',
    roof1: '220 15% 70%',
    roof2: '220 15% 65%',
    roof3: '220 15% 60%',
    stroke: 'hsl(220 15% 45%)',
    strokeLight: 'hsl(220 15% 55% / 0.4)',
    windowFill: 'hsl(220 15% 75%)',
    windowGlow: 'hsl(48 96% 53% / 0.1)',
    doorFill: 'hsl(220 15% 40%)',
    doorHighlight: 'hsl(220 15% 65%)',
    shadow: 'drop-shadow(0 8px 16px rgba(0,0,0,0.12))',
    capsuleBg: 'bg-slate-100 border-slate-300 text-slate-700',
    badge: 'bg-muted text-muted-foreground',
  },
  ready: {
    left1: '262 83% 58%',
    left2: '262 83% 53%',
    left3: '262 83% 48%',
    right1: '262 83% 63%',
    right2: '262 83% 53%',
    roof1: '262 83% 68%',
    roof2: '262 83% 63%',
    roof3: '262 83% 58%',
    stroke: 'hsl(262 83% 45%)',
    strokeLight: 'hsl(262 83% 58% / 0.4)',
    windowFill: 'hsl(48 96% 53%)',
    windowGlow: 'hsl(48 96% 53% / 0.3)',
    doorFill: 'hsl(262 83% 35%)',
    doorHighlight: 'hsl(48 96% 53%)',
    shadow: 'drop-shadow(0 8px 16px rgba(139,92,246,0.25))',
    capsuleBg: 'bg-violet-50 border-violet-300 text-violet-800',
    badge: 'bg-primary/20 text-primary',
  },
  published: {
    left1: '160 84% 39%',
    left2: '160 84% 34%',
    left3: '160 84% 29%',
    right1: '160 84% 44%',
    right2: '160 84% 34%',
    roof1: '160 84% 49%',
    roof2: '160 84% 44%',
    roof3: '160 84% 39%',
    stroke: 'hsl(160 84% 30%)',
    strokeLight: 'hsl(160 84% 39% / 0.4)',
    windowFill: 'hsl(48 96% 53%)',
    windowGlow: 'hsl(48 96% 53% / 0.4)',
    doorFill: 'hsl(160 84% 25%)',
    doorHighlight: 'hsl(48 96% 53%)',
    shadow: 'drop-shadow(0 8px 16px rgba(16,185,129,0.25))',
    capsuleBg: 'bg-emerald-50 border-emerald-300 text-emerald-800',
    badge: 'bg-success/20 text-success',
  },
};

function getStatusColors(status: string) {
  if (status === 'ready') return STATUS_COLORS.ready;
  if (status === 'published') return STATUS_COLORS.published;
  return STATUS_COLORS.draft;
}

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
    height: START_Y + Math.max(0, count - 1) * VERTICAL_STEP + TOTAL_NODE_HEIGHT + 120,
  };
}

function roadPath(x0: number, y0: number, x1: number, y1: number): string {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const midY = (y0 + y1) / 2;
  const bend = Math.min(Math.abs(dx) * 0.6, Math.abs(dy) * 0.4);
  const c1x = x0 + (dx > 0 ? bend : -bend);
  const c2x = x1 - (dx > 0 ? bend : -bend);
  return `M ${x0} ${y0} C ${c1x} ${midY}, ${c2x} ${midY}, ${x1} ${y1}`;
}

/* ─── Isometric Building (admin variant — status-colored) ─── */
function AdminBuilding({
  status,
  variant = 0,
  isHovered = false,
}: {
  status: string;
  variant?: number;
  isHovered?: boolean;
}) {
  const v = BUILDING_VARIANTS[variant % BUILDING_VARIANTS.length];
  const c = getStatusColors(status);
  const prefix = `admin-${status}-${variant}`;

  const shadowFilter = isHovered
    ? `${c.shadow} drop-shadow(0 4px 8px rgba(0,0,0,0.1))`
    : c.shadow;

  const renderWindows = () => {
    const windows = [];
    for (let floor = 0; floor < v.floors; floor++) {
      const baseY = 36 - floor * 10;
      windows.push(
        <g key={`left-${floor}`} fill={c.windowFill} stroke={c.stroke} strokeWidth="0.35">
          <rect x="11" y={baseY - 14} width="4" height="3" rx="0.5" />
          <rect x="17" y={baseY - 12} width="4" height="3" rx="0.5" />
        </g>,
      );
      if (c.windowGlow !== 'transparent') {
        windows.push(
          <g key={`left-glow-${floor}`} fill={c.windowGlow}>
            <rect x="11.5" y={baseY - 13.5} width="3" height="2" rx="0.3" />
            <rect x="17.5" y={baseY - 11.5} width="3" height="2" rx="0.3" />
          </g>,
        );
      }
      windows.push(
        <g key={`right-${floor}`} fill={c.windowFill} stroke={c.strokeLight} strokeWidth="0.35">
          <rect x="29" y={baseY - 14} width="4" height="3" rx="0.5" />
          <rect x="35" y={baseY - 12} width="4" height="3" rx="0.5" />
        </g>,
      );
      if (c.windowGlow !== 'transparent') {
        windows.push(
          <g key={`right-glow-${floor}`} fill={c.windowGlow}>
            <rect x="29.5" y={baseY - 13.5} width="3" height="2" rx="0.3" />
            <rect x="35.5" y={baseY - 11.5} width="3" height="2" rx="0.3" />
          </g>,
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
      className="drop-shadow-xl transition-all duration-300"
      style={{ filter: shadowFilter }}
      aria-hidden
    >
      <defs>
        <linearGradient id={`${prefix}-left`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={`hsl(${c.left1})`} />
          <stop offset="50%" stopColor={`hsl(${c.left2})`} />
          <stop offset="100%" stopColor={`hsl(${c.left3})`} />
        </linearGradient>
        <linearGradient id={`${prefix}-right`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={`hsl(${c.right1})`} />
          <stop offset="100%" stopColor={`hsl(${c.right2})`} />
        </linearGradient>
        <linearGradient id={`${prefix}-roof`} x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor={`hsl(${c.roof1})`} />
          <stop offset="40%" stopColor={`hsl(${c.roof2})`} />
          <stop offset="100%" stopColor={`hsl(${c.roof3})`} />
        </linearGradient>
      </defs>

      <ellipse cx="26" cy="52.5" rx="18" ry="4" fill="rgba(0,0,0,0.1)" />
      <ellipse cx="26" cy="52" rx="14" ry="2.5" fill="rgba(0,0,0,0.06)" />

      {Array.from({ length: v.floors }, (_, floor) => (
        <path
          key={`left-${floor}`}
          d={`M8 ${36 - floor * 10} L26 ${48 - floor * 10} L26 ${28 - floor * 10} L8 ${20 - floor * 10} Z`}
          fill={`url(#${prefix}-left)`}
          stroke={c.stroke}
          strokeWidth="0.5"
        />
      ))}

      {Array.from({ length: v.floors }, (_, floor) => (
        <path
          key={`right-${floor}`}
          d={`M26 ${28 - floor * 10} L26 ${48 - floor * 10} L44 ${40 - floor * 10} L44 ${20 - floor * 10} Z`}
          fill={`url(#${prefix}-right)`}
          stroke={c.strokeLight}
          strokeWidth="0.5"
        />
      ))}

      <path
        d={`M26 ${20 - (v.floors - 1) * 10} L26 ${24 - (v.floors - 1) * 10} L44 ${20 - (v.floors - 1) * 10} L44 ${12 - (v.floors - 1) * 10} L26 ${16 - (v.floors - 1) * 10} L8 ${20 - (v.floors - 1) * 10} L8 ${16 - (v.floors - 1) * 10} Z`}
        fill={`url(#${prefix}-roof)`}
        stroke={c.stroke}
        strokeWidth="0.5"
      />

      <path
        d={`M26 ${16 - (v.floors - 1) * 10} L44 ${12 - (v.floors - 1) * 10}`}
        stroke="hsl(0 0% 100% / 0.35)"
        strokeWidth="0.8"
        strokeLinecap="round"
      />

      {renderWindows()}

      <path d="M22 46 L26 48 L26 44 L22 42 Z" fill={c.doorFill} stroke={c.stroke} strokeWidth="0.5" />
      <path d="M23 45 L23 47" stroke={c.doorHighlight} strokeWidth="0.4" strokeLinecap="round" opacity={0.8} />
    </svg>
  );
}

/* ─── Road Segment ─── */
function AdminRoadSegment({
  from,
  to,
  index,
}: {
  from: { x: number; y: number };
  to: { x: number; y: number };
  index: number;
}) {
  const pathD = roadPath(from.x, from.y, to.x, to.y);
  return (
    <g>
      {/* Curb */}
      <path d={pathD} fill="none" stroke="hsl(220 15% 70%)" strokeWidth="30" strokeLinecap="round" strokeLinejoin="round" />
      {/* Shoulder */}
      <path d={pathD} fill="none" stroke="hsl(220 15% 78%)" strokeWidth="27" strokeLinecap="round" strokeLinejoin="round" />
      {/* Surface */}
      <path d={pathD} fill="none" stroke="hsl(220 15% 88%)" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round" />
      {/* Center dashes */}
      <path d={pathD} fill="none" stroke="hsl(220 15% 75%)" strokeWidth="2" strokeDasharray="8 6" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

/* ─── Add Module Button (between buildings) ─── */
function AddModuleButton({
  x,
  y,
  onClick,
}: {
  x: number;
  y: number;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      className="absolute z-20 flex items-center justify-center w-10 h-10 rounded-full border-2 border-dashed border-primary/40 bg-card text-primary/60 hover:border-primary hover:text-primary hover:bg-primary/5 hover:shadow-lg transition-all"
      style={{
        left: x - 20,
        top: y - 20,
      }}
      whileHover={{ scale: 1.15 }}
      whileTap={{ scale: 0.95 }}
      title="Add module here"
    >
      <Plus className="w-5 h-5" />
    </motion.button>
  );
}

/* ─── Main AdminPipelineView ─── */

interface AdminPipelineViewProps {
  modules: Module[];
  onEnterModule: (moduleId: string) => void;
  onReorder: (items: { id: string; order_index: number }[]) => void;
  onAddModule: (afterIndex: number) => void;
  onDeleteModule: (moduleId: string) => void;
}

export function AdminPipelineView({
  modules,
  onEnterModule,
  onReorder,
  onAddModule,
  onDeleteModule,
}: AdminPipelineViewProps) {
  const [hoveredModule, setHoveredModule] = useState<number | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const sortedModules = useMemo(
    () => [...modules].sort((a, b) => a.order_index - b.order_index),
    [modules],
  );

  const positions = useMemo(() => getNodePositions(sortedModules.length), [sortedModules.length]);
  const { width: pathWidth, height: pathHeight } = useMemo(
    () => getPathBounds(sortedModules.length),
    [sortedModules.length],
  );

  // Compute midpoints for "+" buttons
  const midpoints = useMemo(() => {
    const mids: { x: number; y: number }[] = [];
    for (let i = 0; i < positions.length - 1; i++) {
      mids.push({
        x: (positions[i].x + positions[i + 1].x) / 2,
        y: (positions[i].y + positions[i + 1].y) / 2,
      });
    }
    return mids;
  }, [positions]);

  // Drag-and-drop handlers
  const handleDragStart = useCallback((index: number) => {
    setDragIndex(index);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (dragIndex === null || dragIndex === index) return;
  }, [dragIndex]);

  const handleDrop = useCallback(
    (targetIndex: number) => {
      if (dragIndex === null || dragIndex === targetIndex) {
        setDragIndex(null);
        return;
      }
      const newOrder = [...sortedModules];
      const [moved] = newOrder.splice(dragIndex, 1);
      newOrder.splice(targetIndex, 0, moved);
      const items = newOrder.map((m, i) => ({ id: m.id, order_index: i }));
      onReorder(items);
      setDragIndex(null);
    },
    [dragIndex, sortedModules, onReorder],
  );

  const handleDeleteClick = useCallback(
    (moduleId: string) => {
      if (confirmDeleteId === moduleId) {
        onDeleteModule(moduleId);
        setConfirmDeleteId(null);
      } else {
        setConfirmDeleteId(moduleId);
      }
    },
    [confirmDeleteId, onDeleteModule],
  );

  if (sortedModules.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
          <Layers className="w-8 h-8 text-primary" />
        </div>
        <p className="text-muted-foreground mb-4">
          No modules yet. Add your first module to start building the course path.
        </p>
        <button
          type="button"
          onClick={() => onAddModule(-1)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg border-2 border-dashed border-primary/40 text-primary hover:border-primary hover:bg-primary/5 transition-all"
        >
          <Plus className="w-4 h-4" />
          Add First Module
        </button>
      </div>
    );
  }

  return (
    <div className="relative w-full max-w-full overflow-x-auto" style={{ minHeight: pathHeight }}>
      <div className="relative flex justify-center">
        <div className="relative shrink-0" style={{ width: pathWidth, height: pathHeight }}>
          {/* Road SVG */}
          <svg
            width={pathWidth}
            height={pathHeight}
            viewBox={`0 0 ${pathWidth} ${pathHeight}`}
            className="absolute left-0 top-0 pointer-events-none z-0"
            aria-hidden
          >
            {positions.length > 1 &&
              positions.slice(0, -1).map((from, i) => (
                <AdminRoadSegment
                  key={i}
                  from={from}
                  to={positions[i + 1]}
                  index={i}
                />
              ))}
          </svg>

          {/* "+" buttons between buildings */}
          {midpoints.map((mid, i) => (
            <AddModuleButton
              key={`add-${i}`}
              x={mid.x}
              y={mid.y}
              onClick={() => onAddModule(i)}
            />
          ))}

          {/* Building nodes */}
          {sortedModules.map((module, index) => {
            const pos = positions[index];
            const isHovered = hoveredModule === index;
            const isDragging = dragIndex === index;
            const blockCount = module.content_blocks?.length ?? 0;
            const sc = getStatusColors(module.status);

            return (
              <motion.div
                key={module.id}
                className={`absolute flex flex-col items-center z-10 ${isDragging ? 'opacity-50' : ''}`}
                style={{
                  left: pos.x - PLATFORM_SIZE / 2,
                  top: pos.y - TOTAL_NODE_HEIGHT / 2,
                }}
                draggable
                onDragStart={() => handleDragStart(index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDrop={() => handleDrop(index)}
                onDragEnd={() => setDragIndex(null)}
                onMouseEnter={() => setHoveredModule(index)}
                onMouseLeave={() => {
                  setHoveredModule(null);
                  setConfirmDeleteId(null);
                }}
              >
                {/* Building */}
                <motion.button
                  type="button"
                  onClick={() => onEnterModule(module.id)}
                  className="flex flex-col items-center outline-none transition-transform focus:ring-2 focus:ring-primary/40 focus:ring-offset-2"
                  whileHover={{ scale: 1.05, y: -5 }}
                  whileTap={{ scale: 0.96 }}
                >
                  <div className="relative z-10 flex items-center justify-center mb-1" style={{ height: BUILDING_HEIGHT }}>
                    <AdminBuilding
                      status={module.status}
                      variant={index}
                      isHovered={isHovered}
                    />
                    {/* Ready puck — green checkmark badge to the left of the building */}
                    {module.status === 'ready' && (
                      <div className="absolute -left-2 top-1/2 -translate-y-1/2 flex items-center justify-center w-7 h-7 rounded-full bg-success shadow-lg shadow-success/30 border-2 border-white">
                        <Check className="w-4 h-4 text-white" strokeWidth={3} />
                      </div>
                    )}
                    {/* Drag handle */}
                    <div className="absolute top-1 left-0 p-1 cursor-grab opacity-0 group-hover:opacity-100 transition-opacity">
                      <GripVertical className="w-4 h-4 text-muted-foreground" />
                    </div>
                  </div>

                  {/* Step capsule */}
                  <div
                    className={`rounded-full flex flex-col items-center justify-center min-w-[200px] px-4 py-2.5 border transition-all ${sc.capsuleBg}`}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">
                      Module {index + 1}
                    </span>
                    <span className="text-sm font-semibold leading-tight line-clamp-2 text-center max-w-[180px]">
                      {module.title}
                    </span>
                    <span className="text-[10px] opacity-50 mt-1">
                      {blockCount} block{blockCount !== 1 ? 's' : ''}
                    </span>
                  </div>
                </motion.button>

                {/* Delete button — appears on hover */}
                {isHovered && (
                  <motion.button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteClick(module.id);
                    }}
                    className={`mt-2 flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs transition-all ${
                      confirmDeleteId === module.id
                        ? 'bg-destructive text-destructive-foreground'
                        : 'bg-card border border-border text-muted-foreground hover:text-destructive hover:border-destructive/30'
                    }`}
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <Trash2 className="w-3 h-3" />
                    {confirmDeleteId === module.id ? 'Confirm' : 'Delete'}
                  </motion.button>
                )}
              </motion.div>
            );
          })}

          {/* "+" at the very end of the path */}
          {positions.length > 0 && (
            <AddModuleButton
              x={positions[positions.length - 1].x}
              y={positions[positions.length - 1].y + TOTAL_NODE_HEIGHT / 2 + 40}
              onClick={() => onAddModule(sortedModules.length - 1)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
