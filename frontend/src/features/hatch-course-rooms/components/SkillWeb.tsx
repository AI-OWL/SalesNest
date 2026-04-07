'use client';

import React from 'react';
import { motion } from 'framer-motion';
import type { SkillProgress, SkillId } from '../skills';

export const SKILL_WEB_VIEWBOX = { width: 280, height: 280 };
const CENTER_X = 140;
const CENTER_Y = 140;
const RADIUS = 82;
const LABEL_R = RADIUS * 1.22;

const RADAR_SKILL_ORDER: SkillId[] = [
  'listening',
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

function skillValue(skill: SkillProgress): number {
  return Math.min(100, (skill.level / 3) * 100 + (skill.progress / 100) * 33.33);
}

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
  svgRef?: React.Ref<SVGSVGElement>;
}

export function SkillWeb({
  skills,
  className,
  useRelativeLayout,
  darkMode = false,
  svgRef,
}: SkillWebProps) {
  const skillMap = new Map(skills.map((s) => [s.id, s]));
  const viewBox = `0 0 ${SKILL_WEB_VIEWBOX.width} ${SKILL_WEB_VIEWBOX.height}`;

  const points = RADAR_SKILL_ORDER.map((id) => {
    const skill = skillMap.get(id);
    const value = skill ? skillValue(skill) : 0;
    const r = (value / 100) * RADIUS;
    const angle = (RADAR_SKILL_ORDER.indexOf(id) * 360) / RADAR_SKILL_ORDER.length;
    return polarToXY(angle, r);
  });
  const pointsStr = points.map((p) => `${p.x},${p.y}`).join(' ');

  /* Theme-aware colors via CSS variables (no hex) */
  const gridStroke = 'hsl(var(--hatch-flow-accent) / 0.12)';
  const axisStroke = 'hsl(var(--hatch-flow-accent) / 0.2)';
  const labelFill = 'hsl(var(--muted-foreground))';
  const nodeFill = 'hsl(var(--hatch-flow-accent))';
  const nodeStroke = 'hsl(var(--background))';
  const polygonStroke = 'hsl(var(--hatch-flow-accent))';
  const fillGrad1 = 'hsl(var(--hatch-flow-accent) / 0.25)';
  const fillGrad2 = 'hsl(var(--hatch-flow-highlight) / 0.2)';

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
        ref={svgRef}
        viewBox={viewBox}
        className="max-h-[70vh] sm:max-h-[85vh] w-full max-w-full aspect-square min-w-0"
        style={{ overflow: 'visible' }}
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
      >
        <defs>
          <linearGradient id="skillWebRadarFill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={fillGrad1} />
            <stop offset="100%" stopColor={fillGrad2} />
          </linearGradient>
        </defs>

        {/* Concentric grid polygons */}
        {[0.2, 0.4, 0.6, 0.8, 1].map((t) => {
          const ringPts = RADAR_SKILL_ORDER.map((_, i) => {
            const angle = (i * 360) / RADAR_SKILL_ORDER.length;
            return polarToXY(angle, RADIUS * t);
          });
          const d = ringPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';
          return (
            <path key={t} d={d} fill="none" stroke={gridStroke} strokeWidth="1" />
          );
        })}

        {/* Radial axes */}
        {RADAR_SKILL_ORDER.map((_, i) => {
          const angle = (i * 360) / RADAR_SKILL_ORDER.length;
          const end = polarToXY(angle, RADIUS);
          return (
            <line key={i} x1={CENTER_X} y1={CENTER_Y} x2={end.x} y2={end.y} stroke={axisStroke} strokeWidth="1" />
          );
        })}

        {/* Data polygon */}
        <motion.polygon
          points={pointsStr}
          fill="url(#skillWebRadarFill)"
          stroke={polygonStroke}
          strokeWidth="2"
          strokeLinejoin="round"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.2 }}
        />

        {/* Data point nodes */}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r="4.5"
            fill={nodeFill}
            stroke={nodeStroke}
            strokeWidth="2"
          />
        ))}

        {/* Labels */}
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
              style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.01em' }}
            >
              {SKILL_LABELS[id]}
            </text>
          );
        })}
      </motion.svg>
    </div>
  );
}