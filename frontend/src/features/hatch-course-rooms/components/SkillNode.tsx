'use client';

import type { LucideIcon } from 'lucide-react';
import { Lock } from 'lucide-react';

export type NodeState = 'mastered' | 'available' | 'locked';

export interface SkillNodeProps {
  cx: number;
  cy: number;
  state: NodeState;
  icon: LucideIcon;
  label: string;
  level?: number;
  nodeRadius?: number;
  /** Optional fill for the circle (e.g. url(#gradient)) */
  circleFill?: string;
  /** Optional stroke color when mastered (e.g. cyan for skill web) */
  masteredStrokeColor?: string;
  /** When true, mastered nodes get a soft glow (e.g. in skill web) */
  glowWhenMastered?: boolean;
  /** When true, use light text for label/Lv so they read on dark backgrounds */
  darkMode?: boolean;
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
  circleFill,
  masteredStrokeColor,
  glowWhenMastered = false,
  darkMode = false,
}: SkillNodeProps) {
  const mastered = state === 'mastered';
  const locked = state === 'locked';
  const available = !mastered && !locked;
  const iconColor = darkMode ? (mastered ? 'hsl(var(--hatch-primary-light))' : 'hsl(var(--hatch-node-icon-available-dark))') : (mastered ? 'hsl(var(--hatch-primary))' : 'hsl(var(--hatch-node-text-dark))');
  const fill =
    circleFill ??
    (mastered
      ? 'hsl(var(--primary-foreground))'
      : locked
        ? 'hsl(var(--hatch-node-fill-locked))'
        : darkMode && available
          ? 'hsl(var(--hatch-node-available-bg))'
          : 'hsl(var(--hatch-node-fill-available))');
  const labelColor = darkMode ? (locked ? 'hsl(var(--hatch-node-label-muted))' : 'hsl(var(--hatch-text-on-dark))') : (locked ? 'hsl(var(--hatch-node-label-muted))' : 'hsl(var(--hatch-node-text-dark))');
  const strokeColor =
    mastered && masteredStrokeColor
      ? masteredStrokeColor
      : mastered
        ? 'hsl(var(--hatch-node-stroke-mastered))'
        : locked
          ? 'hsl(var(--hatch-node-label-muted))'
          : darkMode && available
            ? 'hsl(var(--hatch-node-stroke-available) / 0.7)'
            : 'hsl(var(--hatch-node-stroke-available-light))';
  const showGlow = mastered && glowWhenMastered && strokeColor;

  return (
    <g>
      {/* Soft glow halo behind achieved nodes */}
      {showGlow && (
        <circle
          r={nodeRadius + 8}
          cx={cx}
          cy={cy}
          fill={strokeColor}
          opacity={0.22}
        />
      )}
      {showGlow && (
        <circle
          r={nodeRadius + 4}
          cx={cx}
          cy={cy}
          fill={strokeColor}
          opacity={0.35}
        />
      )}
      {/* Node circle — solid fill, subtle shadow only (realistic diagram look) */}
      <circle
        r={nodeRadius}
        cx={cx}
        cy={cy}
        fill={fill}
        stroke={strokeColor}
        strokeWidth={1.2}
        style={
          locked
            ? { filter: 'grayscale(0.3) opacity(0.9)' }
            : { filter: 'drop-shadow(0 1px 2px hsl(var(--foreground) / 0.08))' }
        }
      />
      <g transform={`translate(${cx},${cy})`} style={locked ? { filter: 'grayscale(0.5) opacity(0.9)' } : undefined}>
        <g transform={`translate(${-iconSize / 2},${-iconSize / 2})`}>
          {locked ? (
            <Lock size={iconSize} color="hsl(var(--hatch-node-muted-locked))" strokeWidth={2} />
          ) : (
            <Icon size={iconSize} color={iconColor} strokeWidth={2} />
          )}
        </g>
      </g>
      {level > 0 && (
        <text
          x={cx}
          y={cy + nodeRadius + 10}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={labelColor}
          opacity={0.95}
          style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.02em' }}
        >
          Lv{level}
        </text>
      )}
      <text
        x={cx}
        y={cy + nodeRadius + (level > 0 ? 24 : 20)}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={labelColor}
        opacity={locked ? 0.75 : 0.95}
        style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.01em' }}
      >
        {label}
      </text>
    </g>
  );
}
