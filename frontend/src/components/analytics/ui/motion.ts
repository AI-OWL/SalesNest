'use client';

import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';

/** Tune entire analytics intro pace (delays = seconds / SPEED). */
export const MOTION_SPEED = 1;

/** Intro timeline in seconds from route/section mount. */
export const TIMELINE = {
  headerTitle: 0,
  headerControls: 0.12,
  headerTabs: 0.24,
  infoRow: 0.4,
  talkHeading: 0.5,
  talkCardsStart: 0.6,
  talkCardStagger: 0.12,
  readinessHeading: 0.95,
  kpiCardsStart: 1.05,
  kpiCardStagger: 0.1,
  chartsRow1Start: 1.55,
  chartsRow1Stagger: 0.12,
  chartsRow2Start: 1.95,
  chartsRow2Stagger: 0.12,
  rosterHeading: 2.3,
  rosterCard: 2.38,
  rosterRowsStart: 2.5,
  rosterRowStagger: 0.08,
} as const;

export const MOTION = {
  ease: [0.16, 1, 0.3, 1] as const,
  easeOutCubic: [0.33, 1, 0.68, 1] as const,
  revealOpacity: 0.5,
  revealY: 0.6,
  revealQuickOpacity: 0.5 / 2.4,
  revealQuickY: 0.6 / 2.4,
  count: 1.2,
  countOffset: 0.25,
  progressOffset: 0.35,
  progressDuration: 0.9,
  sparkLineOffset: 0.4,
  sparkLineDuration: 1,
  sparkFillOffset: 1.1,
  sparkFillDuration: 0.4,
  miniBarOffset: 0.35,
  miniBarStagger: 0.06,
  miniBarDuration: 0.8,
  chartLineOffset: 0.3,
  chartLineDuration: 1,
  chartAreaOffset: 1.1,
  chartDotOffset: 1.2,
  barGrowOffset: 0.3,
  barStagger: 0.07,
  barGrowDuration: 0.8,
  barLabelOffset: 0.55,
  funnelOffset: 0.3,
  funnelStagger: 0.12,
  funnelDuration: 0.9,
  leaderboardRowOffset: 0.25,
  leaderboardRowStagger: 0.09,
  leaderboardBarOffset: 0.2,
  leaderboardCardOffset: 0.12,
  rosterProgressOffset: 0.25,
  rosterTrendOffset: 0.2,
  chart: 1000,
  fade: 0.15,
  shimmer: 1.5,

  /** Legacy aliases — prefer TIMELINE + motionDelay */
  staggerTalk: TIMELINE.talkCardStagger,
  staggerKpi: TIMELINE.kpiCardStagger,
  staggerChart: TIMELINE.chartsRow1Stagger,
  staggerRow: TIMELINE.rosterRowStagger,
  delayTitle: TIMELINE.headerTitle,
  delayReading: TIMELINE.infoRow,
  delayTalk: TIMELINE.talkCardsStart,
  delayKpi: TIMELINE.kpiCardsStart,
  delayCharts: TIMELINE.chartsRow1Start,
  delayFunnel: TIMELINE.chartsRow2Start,
  delayLeaderboard: TIMELINE.chartsRow2Start,
  delayTables: TIMELINE.rosterCard,

  fullSequenceMs: 3300,
  quickSequenceMs: 600,
  quickSpeed: 2.4,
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
  sequence: AnalyticsSequencePhase;
  quickActive: boolean;
  /** ms timestamp when the current motion epoch began */
  epochMs: number;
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
  const [epochMs, setEpochMs] = useState(() => Date.now());

  useEffect(() => {
    if (quickActive) setEpochMs(Date.now());
  }, [quickActive]);

  return createElement(
    AnalyticsMotionContext.Provider,
    { value: { sequence, quickActive, epochMs } },
    children,
  );
}

export function useAnalyticsMotion() {
  return useContext(AnalyticsMotionContext);
}

export function useReducedMotionPref() {
  return useReducedMotion() === true;
}

export function motionQuick(ctx: AnalyticsMotionContextValue | null) {
  return Boolean(ctx?.quickActive && ctx.sequence !== 'full');
}

/** Seconds → playback delay (full or quick ×2.4). */
export function motionDelay(seconds: number, quick?: boolean) {
  const scaled = seconds / MOTION_SPEED;
  return quick ? scaled / MOTION.quickSpeed : scaled;
}

export function useMotionQuick() {
  const ctx = useAnalyticsMotion();
  return motionQuick(ctx);
}

/** Full-route intro or quick replay (not idle). */
export function useIntroOnce() {
  const ctx = useContext(AnalyticsMotionContext);
  const reduce = useReducedMotion() === true;
  if (reduce || !ctx) return false;
  return ctx.sequence === 'full' || ctx.quickActive;
}

export function useRevealActive() {
  const ctx = useContext(AnalyticsMotionContext);
  const reduce = useReducedMotion() === true;
  if (reduce || !ctx) return false;
  return ctx.sequence === 'full' || ctx.quickActive;
}

export function resolveRevealTiming(
  ctx: AnalyticsMotionContextValue | null,
  reduceMotion: boolean,
  delaySeconds: number,
) {
  if (reduceMotion || !ctx) {
    return { active: false, opacityDuration: 0, yDuration: 0, delay: 0 };
  }
  const quick = motionQuick(ctx);
  const active = ctx.sequence === 'full' || quick;
  return {
    active,
    opacityDuration: quick ? MOTION.revealQuickOpacity : MOTION.revealOpacity,
    yDuration: quick ? MOTION.revealQuickY : MOTION.revealY,
    delay: motionDelay(delaySeconds, quick),
  };
}

export function useRevealTiming(delaySeconds: number) {
  const ctx = useContext(AnalyticsMotionContext);
  const reduce = useReducedMotion() === true;
  return resolveRevealTiming(ctx, reduce, delaySeconds);
}

export function staggerDelay(start: number, index: number, step: number) {
  return start + index * step;
}

/** Fire `run` once wall-clock reaches epoch + motionDelay(atSeconds). */
export function useMotionAt(atSeconds: number, cardDelaySeconds = 0) {
  const ctx = useAnalyticsMotion();
  const reduce = useReducedMotion() === true;
  const quick = motionQuick(ctx);
  const intro = useIntroOnce();
  const target = motionDelay(cardDelaySeconds + atSeconds, quick);
  const [run, setRun] = useState(() => reduce || !intro);

  useEffect(() => {
    if (reduce || !intro || !ctx) {
      setRun(true);
      return;
    }
    const elapsed = (Date.now() - ctx.epochMs) / 1000;
    const remaining = Math.max(0, target - elapsed);
    if (remaining <= 0) {
      setRun(true);
      return;
    }
    const id = window.setTimeout(() => setRun(true), remaining * 1000);
    return () => window.clearTimeout(id);
  }, [ctx?.epochMs, intro, reduce, target, ctx, quick]);

  return { run, intro, quick, delaySec: target };
}

export function chartBeginMs(
  ctx: AnalyticsMotionContextValue | null,
  reduceMotion: boolean,
  cardDelaySeconds: number,
  offsetSeconds: number,
) {
  const quick = motionQuick(ctx);
  const intro = ctx && (ctx.sequence === 'full' || ctx.quickActive);
  if (reduceMotion || !intro || !ctx) return 0;
  const at = motionDelay(cardDelaySeconds + offsetSeconds, quick);
  const elapsed = (Date.now() - ctx.epochMs) / 1000;
  return Math.max(0, Math.round((at - elapsed) * 1000));
}
