'use client';

import { createContext, createElement, useContext, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';

/** Shared timing for the admin analytics load sequence. */
export const MOTION = {
  ease: [0.16, 1, 0.3, 1] as const,
  reveal: 0.35,
  count: 0.7,
  chart: 700,
  fade: 0.15,
  shimmer: 1.5,
  staggerTalk: 0.05,
  staggerCard: 0.05,
  staggerRow: 0.04,
  delayTitle: 0,
  delayReading: 0.06,
  delayTalk: 0.06,
  delayCards: 0.12,
  delayCharts: 0.22,
  delayRows: 0.32,
} as const;

export const ANALYTICS_EASE_CSS = 'cubic-bezier(0.16, 1, 0.3, 1)';

/** Slightly lifted secondary text so gray stays readable on dark and light surfaces. */
export const ANALYTICS_SECONDARY =
  'text-[color:color-mix(in_oklab,var(--t1)_32%,var(--t2))]';

export const ANALYTICS_CARD =
  'rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_1px_2px_rgba(16,24,40,0.04)] dark:border-[color:var(--line)] dark:bg-[color:var(--s3)]';

export const ANALYTICS_CARD_HOVER =
  'transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-px hover:border-[color:color-mix(in_oklab,var(--t1)_22%,var(--line2))] hover:shadow-[0_8px_24px_-18px_rgba(16,24,40,0.45)]';

const AnalyticsMotionContext = createContext<{ playIntro: boolean } | null>(null);

export function AnalyticsMotionProvider({
  playIntro,
  children,
}: {
  playIntro: boolean;
  children: ReactNode;
}) {
  return createElement(AnalyticsMotionContext.Provider, { value: { playIntro } }, children);
}

export function useAnalyticsMotion() {
  return useContext(AnalyticsMotionContext);
}

/**
 * True only for the first mount while the page is still in its intro sequence.
 * Later tab switches and data refreshes stay still.
 */
export function useIntroOnce() {
  const ctx = useContext(AnalyticsMotionContext);
  const [intro] = useState(ctx?.playIntro === true);
  const reduce = useReducedMotion() === true;
  return intro && !reduce;
}

export function staggerDelay(start: number, index: number, step: number) {
  return start + index * step;
}
