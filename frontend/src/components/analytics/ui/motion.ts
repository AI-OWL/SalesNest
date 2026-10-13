'use client';

import { createContext, createElement, useContext, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';

/**
 * Admin analytics entrance timeline (~3s full, ~600ms quick).
 * Delays are when each block *starts*; stagger* is per-item offset inside a block.
 */
export const MOTION = {
  ease: [0.16, 1, 0.3, 1] as const,
  /** Fade + rise on blocks */
  reveal: 0.5,
  revealQuick: 0.22,
  /** KPI / stat numbers */
  count: 1.2,
  /** Recharts bar/line/area */
  chart: 800,
  /** Tab / filter crossfade */
  fade: 0.15,
  shimmer: 1.5,

  staggerTalk: 0.1,
  staggerKpi: 0.1,
  staggerChart: 0.12,
  staggerRow: 0.08,

  delayTitle: 0,
  delayReading: 0.45,
  delayTalk: 0.55,
  delayKpi: 1.05,
  delayCharts: 1.65,
  delayFunnel: 1.85,
  delayLeaderboard: 2.05,
  delayTables: 2.35,

  /** Full intro window after first content paint */
  fullSequenceMs: 3200,
  quickSequenceMs: 650,
  /** Scale delays in quick mode so the page finishes in ~600ms */
  quickDelayScale: 0.2,
} as const;

export const ANALYTICS_EASE_CSS = 'cubic-bezier(0.16, 1, 0.3, 1)';

export const ANALYTICS_SECONDARY =
  'text-[color:color-mix(in_oklab,var(--t1)_32%,var(--t2))]';

export const ANALYTICS_CARD =
  'rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_1px_2px_rgba(16,24,40,0.04)] dark:border-[color:var(--line)] dark:bg-[color:var(--s3)]';

export const ANALYTICS_CARD_HOVER =
  'transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-px hover:border-[color:color-mix(in_oklab,var(--t1)_22%,var(--line2))] hover:shadow-[0_8px_24px_-18px_rgba(16,24,40,0.45)]';

export type AnalyticsSequencePhase = 'full' | 'idle';

type AnalyticsMotionContextValue = {
  /** First visit timeline (count-up, chart grow, long staggers) */
  sequence: AnalyticsSequencePhase;
  /** Short replay after tab / filter change */
  quickActive: boolean;
};

const AnalyticsMotionContext = createContext<AnalyticsMotionContextValue | null>(null);

export function AnalyticsMotionProvider({
  sequence,
  quickActive,
  children,
}: {
  sequence: AnalyticsSequencePhase;
  quickActive: boolean;
  children: ReactNode;
}) {
  return createElement(
    AnalyticsMotionContext.Provider,
    { value: { sequence, quickActive } },
    children,
  );
}

export function useAnalyticsMotion() {
  return useContext(AnalyticsMotionContext);
}

export function useReducedMotionPref() {
  return useReducedMotion() === true;
}

/** Full-route intro only (count-up + chart entrance). Latched on first mount. */
export function useIntroOnce() {
  const ctx = useContext(AnalyticsMotionContext);
  const [intro] = useState(ctx?.sequence === 'full');
  const reduce = useReducedMotion() === true;
  return intro && !reduce;
}

/** Whether Reveal / row entrances should run. */
export function useRevealActive() {
  const ctx = useContext(AnalyticsMotionContext);
  const reduce = useReducedMotion() === true;
  if (reduce || !ctx) return false;
  return ctx.sequence === 'full' || ctx.quickActive;
}

export function resolveRevealTiming(
  ctx: AnalyticsMotionContextValue | null,
  reduceMotion: boolean,
  delay: number,
) {
  if (reduceMotion || !ctx) {
    return { active: false, duration: 0, delay: 0 };
  }
  const quick = ctx.quickActive && ctx.sequence !== 'full';
  const active = ctx.sequence === 'full' || quick;
  return {
    active,
    duration: quick ? MOTION.revealQuick : MOTION.reveal,
    delay: quick ? delay * MOTION.quickDelayScale : delay,
  };
}

export function useRevealTiming(delay: number) {
  const ctx = useContext(AnalyticsMotionContext);
  const reduce = useReducedMotion() === true;
  return resolveRevealTiming(ctx, reduce, delay);
}

export function staggerDelay(start: number, index: number, step: number) {
  return start + index * step;
}
