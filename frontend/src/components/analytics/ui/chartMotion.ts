'use client';

import { useMemo } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  MOTION,
  chartBeginMs,
  useAnalyticsMotion,
  useIntroOnce,
} from '@/components/analytics/ui/motion';

export function useChartMotion(cardDelaySeconds = 0, lineOffsetSeconds: number = MOTION.chartLineOffset) {
  const ctx = useAnalyticsMotion();
  const intro = useIntroOnce();
  const reduce = useReducedMotion() === true;
  const active = intro && !reduce;

  const animationBegin = useMemo(
    () => chartBeginMs(ctx, reduce, cardDelaySeconds, lineOffsetSeconds),
    [ctx, reduce, cardDelaySeconds, lineOffsetSeconds, ctx?.epochMs, ctx?.quickActive, ctx?.sequence],
  );

  const quick = ctx?.quickActive && ctx.sequence !== 'full';
  const duration = quick ? Math.round(MOTION.chart / MOTION.quickSpeed) : MOTION.chart;

  return {
    isAnimationActive: active,
    animationDuration: duration,
    animationEasing: 'ease-out' as const,
    animationBegin,
    cardDelaySeconds,
  };
}
