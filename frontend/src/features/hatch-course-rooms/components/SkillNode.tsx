'use client';

import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { Lock } from 'lucide-react';

const LAVENDER = '#A78BFA';
const PURPLE = '#7C3AED';
const TEXT_DARK = '#2E1065';
const MUTED_LOCKED = 'rgba(46, 16, 101, 0.4)';

export type NodeState = 'mastered' | 'available' | 'locked';

export interface SkillNodeProps {
  cx: number;
  cy: number;
  state: NodeState;
  icon: LucideIcon;
  label: string;
  level?: number;
  nodeRadius?: number;
}

const iconSize = 22;

export function SkillNode({
  cx,
  cy,
  state,
  icon: Icon,
  label,
  level = 0,
  nodeRadius = 20,
}: SkillNodeProps) {
  const mastered = state === 'mastered';
  const locked = state === 'locked';
  const iconColor = mastered ? PURPLE : TEXT_DARK;

  return (
    <g>
      {/* Lavender outer glow */}
      {(mastered || state === 'available') && (
        <circle
          r={nodeRadius + 10}
          cx={cx}
          cy={cy}
          fill="none"
          stroke={LAVENDER}
          strokeWidth="2"
          strokeOpacity={0.4}
          style={{ filter: 'drop-shadow(0 0 10px rgba(167, 139, 250, 0.5))' }}
        />
      )}
      {mastered && (
        <motion.circle
          r={nodeRadius + 6}
          cx={cx}
          cy={cy}
          fill="none"
          stroke={LAVENDER}
          strokeWidth="1.5"
          strokeOpacity={0.5}
          style={{ filter: 'drop-shadow(0 0 8px rgba(167, 139, 250, 0.6))' }}
          animate={{ opacity: [0.5, 0.9, 0.5] }}
          transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
      {/* Node: white fill with lavender glow */}
      <circle
        r={nodeRadius}
        cx={cx}
        cy={cy}
        fill={mastered ? '#ffffff' : locked ? 'rgba(245, 243, 255, 0.8)' : 'rgba(255,255,255,0.9)'}
        stroke={mastered ? LAVENDER : locked ? 'rgba(124, 58, 237, 0.2)' : LAVENDER}
        strokeWidth={mastered ? 2 : 1.5}
        style={mastered ? { filter: 'drop-shadow(0 0 8px rgba(167, 139, 250, 0.5))' } : locked ? { filter: 'grayscale(0.5) opacity(0.7)' } : undefined}
      />
      <g transform={`translate(${cx},${cy})`} style={locked ? { filter: 'grayscale(0.6) opacity(0.8)' } : undefined}>
        <g transform={`translate(${-iconSize / 2},${-iconSize / 2})`}>
          {locked ? (
            <Lock size={iconSize} color={MUTED_LOCKED} strokeWidth={2} />
          ) : (
            <Icon size={iconSize} color={iconColor} strokeWidth={2} />
          )}
        </g>
      </g>
      {level > 0 && (
        <text
          x={cx}
          y={cy + nodeRadius + 14}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={TEXT_DARK}
          opacity={0.9}
          style={{ fontSize: 10, fontWeight: 600 }}
        >
          Lv{level}
        </text>
      )}
      <text
        x={cx}
        y={cy + nodeRadius + (level > 0 ? 28 : 24)}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={TEXT_DARK}
        opacity={0.85}
        style={{ fontSize: 11 }}
      >
        {label}
      </text>
    </g>
  );
}
