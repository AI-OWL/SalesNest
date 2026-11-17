'use client';

import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { ADMIN_DENSE_PANEL } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { cn } from '@/lib/utils';

/**
 * Static panel for People & Readiness.
 * Avoids AnalyticsCard's Framer `variants` (opacity 0 until a ViewMotion ancestor
 * fires `show`): tab switches were leaving content invisible.
 */
export function PeoplePanel({
  className,
  padded = true,
  children,
  ...props
}: {
  className?: string;
  padded?: boolean;
  children: ReactNode;
} & Omit<ComponentPropsWithoutRef<'section'>, 'children'>) {
  return (
    <section
      className={cn(ADMIN_DENSE_PANEL, !padded && 'p-0', className)}
      {...props}
    >
      {children}
    </section>
  );
}
