'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Tab panels swap instantly — no exit animation that blanks the page. */
export function AnalyticsTabTransition({
  className,
  children,
}: {
  panelKey?: string;
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn('min-w-0', className)}>{children}</div>;
}
