'use client';

import { Lock, Zap, Check } from 'lucide-react';
import { getCallStatus } from '../progressStorage';
import type { Course, Module } from '../types';

/** Simple flat 2D building with roof cap, windows, and entrance */
function FlatBuilding({
  variant,
  className,
}: {
  variant: 'completed' | 'active' | 'locked';
  className?: string;
}) {
  const isActive = variant === 'active';
  const isCompleted = variant === 'completed';

  const base = isCompleted ? '#059669' : isActive ? '#7c3aed' : '#9ca3af';
  const cap = isCompleted ? '#047857' : isActive ? '#6d28d9' : '#6b7280';
  const windowColor = isCompleted ? 'rgba(255,255,255,0.35)' : isActive ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.25)';

  return (
    <svg viewBox="0 0 60 88" className={className} fill="none" aria-hidden>
      {/* Flat roof cap */}
      <rect x="2" y="0" width="56" height="10" rx="3" fill={cap} />
      {/* Building body */}
      <rect x="2" y="10" width="56" height="76" rx="4" fill={base} />
      {/* Windows - 2 columns, 4 rows */}
      {[18, 32, 46, 60].map((y) => (
        <g key={y}>
          <rect x="10" y={y} width="14" height="10" rx="2" fill={windowColor} />
          <rect x="36" y={y} width="14" height="10" rx="2" fill={windowColor} />
        </g>
      ))}
      {/* Ground entrance */}
      <rect x="22" y="72" width="16" height="12" rx="2" fill={cap} />
    </svg>
  );
}

const VERTICAL_GAP = 200;
const LEFT_OFFSET = 180;
const RIGHT_OFFSET = 180;

export interface PipelineViewProps {
  course: Course;
  onEnterModule: (moduleId: string) => void;
  onModuleSelect?: (module: Module) => void;
}

export function PipelineView({ course, onEnterModule }: PipelineViewProps) {
  const { id: courseId, modules } = course;

  const currentIndex = modules.findIndex((m) => getCallStatus(courseId, m.id) !== 'success');
  const currentModuleIndex = currentIndex >= 0 ? currentIndex : modules.length - 1;

  const isCompleted = (index: number) => getCallStatus(courseId, modules[index].id) === 'success';
  const isLocked = (index: number) => index > 0 && !isCompleted(index - 1);
  const isActive = (index: number) => index === currentModuleIndex && !isCompleted(index);

  const totalHeight = modules.length * VERTICAL_GAP + 200;

  return (
    <div className="relative w-full mx-auto overflow-visible py-8">
      {/* Simple connector lines between modules */}
      <svg
        className="absolute inset-0 pointer-events-none w-full"
        style={{ height: totalHeight }}
        viewBox={`0 0 1200 ${totalHeight}`}
        preserveAspectRatio="xMidYMid meet"
      >
        {modules.slice(0, -1).map((module, index) => {
          const isStartLeft = index % 2 === 0;
          const isEndLeft = (index + 1) % 2 === 0;

          const startX = isStartLeft ? 280 : 920;
          const startY = index * VERTICAL_GAP + 140;
          const endX = isEndLeft ? 280 : 920;
          const endY = (index + 1) * VERTICAL_GAP + 140;

          const midY = (startY + endY) / 2;
          const pathD = `M ${startX} ${startY} L ${startX} ${midY} L ${endX} ${midY} L ${endX} ${endY}`;

          const completed = isCompleted(index);
          const active = isActive(index);
          const nextActive = isActive(index + 1);
          const nextCompleted = isCompleted(index + 1);

          let strokeColor = '#d1d5db';
          if (completed && nextCompleted) strokeColor = '#059669';
          else if (active || nextActive) strokeColor = '#7c3aed';
          else if (completed || nextCompleted) strokeColor = '#059669';

          return (
            <path
              key={module.id}
              d={pathD}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={completed || active || nextCompleted || nextActive ? 0.9 : 0.5}
            />
          );
        })}
      </svg>

      {/* Modules Container */}
      <div className="relative" style={{ minHeight: totalHeight }}>
        {modules.map((module, index) => {
          const completed = isCompleted(index);
          const locked = isLocked(index);
          const active = isActive(index);
          const unlocked = !locked;
          
          const isLeft = index % 2 === 0;
          const buildingVariant = completed ? 'completed' : active ? 'active' : 'locked';

          return (
            <div
              key={module.id}
              className={`absolute flex items-center gap-8 transition-all duration-300 rounded-2xl p-4 ${
                isLeft ? 'flex-row' : 'flex-row-reverse'
              } ${unlocked ? 'hover:bg-black/5' : ''}`}
              style={{
                left: isLeft ? `${LEFT_OFFSET}px` : 'auto',
                right: isLeft ? 'auto' : `${RIGHT_OFFSET}px`,
                top: `${index * VERTICAL_GAP + 100}px`,
                zIndex: 10,
                maxWidth: '520px',
              }}
            >
              <div className="relative flex-shrink-0">
                <button
                  type="button"
                  onClick={() => unlocked && onEnterModule(module.id)}
                  disabled={!unlocked}
                  className={`relative transition-all duration-300 rounded-xl ${
                    unlocked ? 'hover:scale-[1.02] hover:shadow-lg cursor-pointer' : 'cursor-not-allowed opacity-60'
                  }`}
                >
                  <FlatBuilding variant={buildingVariant} className="w-[56px] h-[82px]" />
                  <div
                    className={`absolute -top-1.5 -right-1.5 w-8 h-8 rounded-full border-2 border-white flex items-center justify-center shadow-md ${
                      locked ? 'bg-gray-500' : completed ? 'bg-emerald-500' : 'bg-purple-500'
                    } ${active ? 'animate-pulse' : ''}`}
                  >
                    {locked && <Lock className="w-4 h-4 text-white" />}
                    {completed && <Check className="w-4 h-4 text-white stroke-[2.5]" />}
                    {active && <Zap className="w-4 h-4 text-white fill-white" />}
                  </div>
                </button>
              </div>

              <div className={`flex flex-col flex-1 min-w-0 ${isLeft ? 'text-left items-start' : 'text-right items-end'}`}>
                {active && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-500/15 text-purple-700 text-xs font-semibold mb-2 border border-purple-400/40">
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse" />
                    You are here
                  </span>
                )}
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-widest mb-0.5">
                  Module {index + 1}
                </span>
                <h3 className={`text-lg font-bold leading-snug ${locked ? 'text-slate-400' : 'text-slate-900'}`}>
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