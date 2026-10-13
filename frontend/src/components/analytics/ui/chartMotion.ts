'use client';

import { useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { MOTION, useAnalyticsMotion } from '@/components/analytics/ui/motion';

export function useChartMotion() {
  const ctx = useAnalyticsMotion();
  const [fullIntro] = useState(ctx?.sequence === 'full');
  const reduce = useReducedMotion() === true;
  const active = fullIntro && !reduce;
  return {
    isAnimationActive: active,
    animationDuration: MOTION.chart,
    animationEasing: 'ease-out' as const,
  };
}
