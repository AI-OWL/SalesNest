'use client';

import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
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
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'rounded-[11px] shadow-[0_1px_0_color-mix(in_oklab,var(--t1)_4%,transparent)]',
        padded && 'px-6 py-[22px]',
        className,
      )}
      {...props}
    >
      {children}
    </section>
  );
}
