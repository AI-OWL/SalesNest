'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { MessageCircle, Headphones, Shield, Target, ListChecks } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { SkillProgress, SkillId } from '../skills';
import { SkillNode, type NodeState } from './SkillNode';

const LAVENDER = '#A78BFA';
const PURPLE = '#7C3AED';

// Tree layout: Discovery → Active Listening; then branches to Objection Handling & Value Framing; then Closing & Next Steps (exported for pipeline connection path)
export const SKILL_TREE_VIEWBOX = { width: 260, height: 450 };
export const SKILL_TREE_NODE_POSITIONS: Record<SkillId, { x: number; y: number }> = {
  discovery: { x: 120, y: 80 },
  listening: { x: 120, y: 170 },
  objections: { x: 180, y: 280 },
  value_framing: { x: 80, y: 280 },
  closing: { x: 180, y: 390 },
  next_steps: { x: 80, y: 390 },
} as const;
const NODE_POSITIONS = SKILL_TREE_NODE_POSITIONS;

const SKILL_LABELS: Record<SkillId, string> = {
  discovery: 'Discovery',
  listening: 'Active Listening',
  objections: 'Objection Handling',
  value_framing: 'Value Framing',
  closing: 'Closing',
  next_steps: 'Next Steps',
};

const SKILL_ICONS: Record<SkillId, LucideIcon> = {
  discovery: MessageCircle,
  listening: Headphones,
  objections: Shield,
  value_framing: Target,
  closing: Target,
  next_steps: ListChecks,
};

// Parent in tree for unlock dependency
const TREE_PARENT: Partial<Record<SkillId, SkillId>> = {
  listening: 'discovery',
  objections: 'listening',
  value_framing: 'listening',
  closing: 'objections',
  next_steps: 'value_framing',
};

type Edge = { from: SkillId; to: SkillId; path: string };

function getNodeState(skill: SkillProgress, progressMap: Map<SkillId, SkillProgress>): NodeState {
  if (skill.level > 0 || skill.progress > 0) return 'mastered';
  const parentId = TREE_PARENT[skill.id];
  if (!parentId) return 'available';
  const parent = progressMap.get(parentId);
  if (parent && (parent.level > 0 || parent.progress > 0)) return 'available';
  return 'locked';
}

function isMastered(skill: SkillProgress): boolean {
  return skill.level > 0 || skill.progress > 0;
}

const NODE_R = 20;

// Build edges: vertical lines + curved branches (C = cubic Bezier: from, ctrl1, ctrl2, to)
const EDGES: Edge[] = [
  { from: 'discovery', to: 'listening', path: `M 120 ${80 + NODE_R} L 120 ${170 - NODE_R}` },
  // Right branch: (120,170) → (180,280), curve right then down
  { from: 'listening', to: 'objections', path: `M 120 ${170 + NODE_R} C 180 ${170 + 30}, 120 ${280 - 30}, 180 ${280 - NODE_R}` },
  // Left branch: (120,170) → (80,280), curve left then down
  { from: 'listening', to: 'value_framing', path: `M 120 ${170 + NODE_R} C 80 ${170 + 30}, 120 ${280 - 30}, 80 ${280 - NODE_R}` },
  { from: 'objections', to: 'closing', path: `M 180 ${280 + NODE_R} L 180 ${390 - NODE_R}` },
  { from: 'value_framing', to: 'next_steps', path: `M 80 ${280 + NODE_R} L 80 ${390 - NODE_R}` },
];

export interface SkillTreeGraphProps {
  skills: SkillProgress[];
  className?: string;
  /** Optional ref to the SVG element (e.g. for pipeline connection path measurement) */
  svgRef?: React.RefObject<SVGSVGElement | null>;
  /** When true, use relative layout instead of absolute (e.g. inside pipeline sidebar) */
  useRelativeLayout?: boolean;
}

export function SkillTreeGraph({ skills, className, svgRef, useRelativeLayout }: SkillTreeGraphProps) {
  const progressMap = new Map(skills.map((s) => [s.id, s]));
  const viewBox = '0 0 260 450';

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
        className="max-h-[85vh] w-full min-w-[220px]"
        style={{
          maxHeight: '85vh',
          overflow: 'visible',
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6 }}
      >
        <defs>
          <linearGradient id="skill-tube-gradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="50%" stopColor={LAVENDER} stopOpacity="0.9" />
            <stop offset="100%" stopColor={LAVENDER} stopOpacity="0.85" />
          </linearGradient>
        </defs>

        {/* Paths: lavender glass tube with white inner core (draw lavender first, then thin white) */}
        {EDGES.map(({ from, to, path }) => {
          const fromSkill = progressMap.get(from);
          const mastered = fromSkill ? isMastered(fromSkill) : false;
          const strokeColor = mastered ? LAVENDER : 'rgba(167, 139, 250, 0.35)';
          const strokeWidth = mastered ? 4 : 2;
          return (
            <g key={`${from}-${to}`}>
              {/* Outer lavender tube */}
              <path
                d={path}
                fill="none"
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* White inner core for mastered paths */}
              {mastered && (
                <path
                  d={path}
                  fill="none"
                  stroke="rgba(255,255,255,0.9)"
                  strokeWidth={strokeWidth * 0.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </g>
          );
        })}

        {/* Nodes */}
        {(Object.keys(NODE_POSITIONS) as SkillId[]).map((id) => {
          const skill = progressMap.get(id);
          if (!skill) return null;
          const pos = NODE_POSITIONS[id];
          const state = getNodeState(skill, progressMap);
          const Icon = SKILL_ICONS[id];
          return (
            <SkillNode
              key={id}
              cx={pos.x}
              cy={pos.y}
              state={state}
              icon={Icon}
              label={SKILL_LABELS[id]}
              level={skill.level}
              nodeRadius={NODE_R}
            />
          );
        })}
      </motion.svg>
    </div>
  );
}
