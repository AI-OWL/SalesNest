'use client';

import React from 'react';
import { motion } from 'framer-motion';
import type { SkillProgress, SkillId } from '../skills';

// Radar chart: same viewBox as before for layout compatibility
export const SKILL_WEB_VIEWBOX = { width: 280, height: 280 };
const CENTER_X = 140;
const CENTER_Y = 140;
const RADIUS = 82;
const LABEL_R = RADIUS * 1.18;

// Skill order for axes: top (0°) then clockwise
const RADAR_SKILL_ORDER: SkillId[] = [
  'listening',     // top
  'discovery',
  'objections',
  'value_framing',
  'next_steps',
  'closing',
];

const SKILL_LABELS: Record<SkillId, string> = {
  discovery: 'Discovery',
  listening: 'Active Listening',
  objections: 'Objection Handling',
  value_framing: 'Value Framing',
  closing: 'Closing',
  next_steps: 'Next Steps',
};

/** 0–100 value from level (0–3) and progress (0–100) */
function skillValue(skill: SkillProgress): number {
  return Math.min(100, (skill.level / 3) * 100 + (skill.progress / 100) * 33.33);
}

// Polar: 0° = top, clockwise. x = cx + r*sin(θ), y = cy - r*cos(θ)
function polarToXY(angleDeg: number, r: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: CENTER_X + r * Math.sin(rad),
    y: CENTER_Y - r * Math.cos(rad),
  };
}

export const SKILL_WEB_NODE_POSITIONS: Record<SkillId, { x: number; y: number }> = (() => {
  const out: Record<string, { x: number; y: number }> = {};
  RADAR_SKILL_ORDER.forEach((id, i) => {
    const angle = (i * 360) / RADAR_SKILL_ORDER.length;
    out[id] = polarToXY(angle, RADIUS);
  });
  return out as Record<SkillId, { x: number; y: number }>;
})();

export interface SkillWebProps {
  skills: SkillProgress[];
  className?: string;
  useRelativeLayout?: boolean;
  darkMode?: boolean;
}

export function SkillWeb({ skills, className, useRelativeLayout, darkMode = false }: SkillWebProps) {
  const skillMap = new Map(skills.map((s) => [s.id, s]));
  const viewBox = `0 0 ${SKILL_WEB_VIEWBOX.width} ${SKILL_WEB_VIEWBOX.height}`;

  // Polygon points: one per skill, radius scaled by value (0–100)
  const points = RADAR_SKILL_ORDER.map((id) => {
    const skill = skillMap.get(id);
    const value = skill ? skillValue(skill) : 0;
    const r = (value / 100) * RADIUS;
    const angle = (RADAR_SKILL_ORDER.indexOf(id) * 360) / RADAR_SKILL_ORDER.length;
    return polarToXY(angle, r);
  });
  const pointsStr = points.map((p) => `${p.x},${p.y}`).join(' ');

  const gridStroke = darkMode ? 'rgba(168, 85, 247, 0.2)' : 'rgba(147, 51, 234, 0.25)';
  const axisStroke = darkMode ? 'rgba(168, 85, 247, 0.35)' : 'rgba(147, 51, 234, 0.3)';
  const labelFill = darkMode ? '#e9d5ff' : 'hsl(262 30% 25%)';
  const nodeFill = darkMode ? '#a78bfa' : '#8b5cf6';
  const polygonStroke = darkMode ? '#a78bfa' : '#7c3aed';

  return (
    <div
      className={
        useRelativeLayout
          ? `pointer-events-none relative flex w-full items-center justify-center ${className ?? ''}`
          : `pointer-events-none absolute right-0 top-0 bottom-0 hidden md:flex w-56 lg:w-64 items-center justify-center ${className ?? ''}`
      }
      style={{ zIndex: 10 }}
      aria-hidden
    >
      <motion.svg
        viewBox={viewBox}
        className="max-h-[85vh] w-full min-w-[200px] aspect-square"
        style={{ maxHeight: '85vh', overflow: 'visible' }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6 }}
      >
        <defs>
          <linearGradient id="skillWebRadarFill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={darkMode ? 'rgba(168, 85, 247, 0.35)' : 'rgba(168, 85, 247, 0.4)'} />
            <stop offset="100%" stopColor={darkMode ? 'rgba(236, 72, 153, 0.35)' : 'rgba(236, 72, 153, 0.4)'} />
          </linearGradient>
          <filter id="skillWebNodeGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Concentric grid circles (5 levels) */}
        {[0.2, 0.4, 0.6, 0.8, 1].map((t) => (
          <circle
            key={t}
            cx={CENTER_X}
            cy={CENTER_Y}
            r={RADIUS * t}
            fill="none"
            stroke={gridStroke}
            strokeWidth="1"
          />
        ))}

        {/* Radial axes */}
        {RADAR_SKILL_ORDER.map((_, i) => {
          const angle = (i * 360) / RADAR_SKILL_ORDER.length;
          const end = polarToXY(angle, RADIUS);
          return (
            <line
              key={i}
              x1={CENTER_X}
              y1={CENTER_Y}
              x2={end.x}
              y2={end.y}
              stroke={axisStroke}
              strokeWidth="1"
            />
          );
        })}

        {/* Filled polygon (skill progression) */}
        <polygon
          points={pointsStr}
          fill="url(#skillWebRadarFill)"
          stroke={polygonStroke}
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Glowing nodes at each vertex */}
        {points.map((p, i) => (
          <g key={i}>
            <circle
              cx={p.x}
              cy={p.y}
              r="5"
              fill={nodeFill}
              opacity="0.9"
              filter="url(#skillWebNodeGlow)"
            />
            <circle
              cx={p.x}
              cy={p.y}
              r="4"
              fill={nodeFill}
            />
          </g>
        ))}

        {/* Labels outside the chart */}
        {RADAR_SKILL_ORDER.map((id, i) => {
          const angle = (i * 360) / RADAR_SKILL_ORDER.length;
          const pos = polarToXY(angle, LABEL_R);
          return (
            <text
              key={id}
              x={pos.x}
              y={pos.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={labelFill}
              style={{ fontSize: 11, fontWeight: 500 }}
            >
              {SKILL_LABELS[id]}
            </text>
          );
        })}
      </motion.svg>
    </div>
  );
}
