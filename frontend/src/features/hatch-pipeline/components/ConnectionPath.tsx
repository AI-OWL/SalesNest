'use client';

import React from 'react';
import { motion } from 'framer-motion';

/** Design system: lavender #A78BFA, neon glow from design-system.json */
const LAVENDER = '#A78BFA';
const NEON_GLOW_FILTER = 'drop-shadow(0 0 6px rgba(167, 139, 250, 0.9)) drop-shadow(0 0 12px rgba(167, 139, 250, 0.5))';

const PATH_DRAW_DURATION = 1;

export interface ConnectionPathProps {
  /** Start point (e.g. building center) in same coordinate system as width/height */
  from: { x: number; y: number };
  /** End point (e.g. next locked node) */
  to: { x: number; y: number };
  /** SVG viewBox / pixel dimensions so path coordinates map 1:1 */
  width: number;
  height: number;
  /** Optional className for the SVG container */
  className?: string;
  /** Stroke width for the path */
  strokeWidth?: number;
  /** When true, path draws from start to end with Framer Motion (lavender draw) */
  animate?: boolean;
  /** Called when the path draw animation completes */
  onAnimationComplete?: () => void;
}

/**
 * Cubic Bézier curve from `from` to `to` with control points chosen for a smooth S-curve.
 * Uses design-system lavender and neon glow filter.
 */
function cubicPath(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.sqrt(dx * dx + dy * dy) * 0.4;
  const c1x = from.x + dist;
  const c1y = from.y;
  const c2x = to.x - dist;
  const c2y = to.y;
  return `M ${from.x} ${from.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${to.x} ${to.y}`;
}

export function ConnectionPath({
  from,
  to,
  width,
  height,
  className = '',
  strokeWidth = 3,
  animate = false,
  onAnimationComplete,
}: ConnectionPathProps) {
  const d = cubicPath(from, to);

  const pathTransition = {
    duration: PATH_DRAW_DURATION,
    ease: [0.25, 0.46, 0.45, 0.94] as const,
  };

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`pointer-events-none absolute left-0 top-0 ${className}`}
      style={{
        filter: NEON_GLOW_FILTER,
      }}
      aria-hidden
    >
      <defs>
        <linearGradient id="connection-path-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={LAVENDER} stopOpacity={0.95} />
          <stop offset="100%" stopColor={LAVENDER} stopOpacity={0.85} />
        </linearGradient>
      </defs>
      {/* Outer lavender tube — draw animation via pathLength */}
      <motion.path
        d={d}
        fill="none"
        stroke="url(#connection-path-gradient)"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={animate ? { pathLength: 0.001 } : { pathLength: 1 }}
        animate={{ pathLength: 1 }}
        transition={animate ? pathTransition : { duration: 0 }}
        style={{ pathLength: 1, pathOffset: 0 }}
        onAnimationComplete={animate ? onAnimationComplete : undefined}
      />
      {/* White inner core for glass-tube effect */}
      <motion.path
        d={d}
        fill="none"
        stroke="rgba(255,255,255,0.85)"
        strokeWidth={strokeWidth * 0.45}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={animate ? { pathLength: 0.001 } : { pathLength: 1 }}
        animate={{ pathLength: 1 }}
        transition={animate ? pathTransition : { duration: 0 }}
        style={{ pathLength: 1, pathOffset: 0 }}
      />
    </svg>
  );
}
