'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY } from '@/components/layout/enterprisePageChrome';
import { FloorRail } from '@/features/deal-feed/components/FloorRail';

export function FlockFrame({ children }: { children: ReactNode }) {
  return <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>{children}</div>;
}

export function FlockShell({ children }: { children: ReactNode }) {
  return (
    <FlockFrame>
      <div className="grid w-full items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,22rem)] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">{children}</div>
        <FloorRail />
      </div>
    </FlockFrame>
  );
}

export function flockButtonClass(active = false) {
  return cn(
    'rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
    active
      ? 'border-[color:var(--blue)] bg-[color:var(--s2)] text-[color:var(--t1)]'
      : 'border-[color:var(--line)] bg-[color:var(--s1)] text-[color:var(--t1)] hover:border-[color:var(--blue)]',
  );
}
