'use client';

import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { MOTION } from '@/components/analytics/ui/motion';

export function Skeleton({
  className,
  style,
  width,
}: {
  className?: string;
  style?: CSSProperties;
  width?: string | number;
}) {
  return (
    <div
      aria-hidden
      className={cn('sn-sk h-4 motion-reduce:animate-none', className)}
      style={{ animationDuration: `${MOTION.shimmer}s`, width, ...style }}
    />
  );
}
