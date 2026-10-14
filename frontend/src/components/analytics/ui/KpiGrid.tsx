'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type KpiGridColumns = 2 | 3 | 4 | 5;

/**
 * Equal columns via minmax(0, 1fr) so long labels cannot widen a cell.
 * One column on mobile, two from sm, N equal columns from lg.
 */
const COLUMNS: Record<KpiGridColumns, string> = {
  2: 'sm:grid-cols-[repeat(2,minmax(0,1fr))]',
  3: 'sm:grid-cols-[repeat(2,minmax(0,1fr))] lg:grid-cols-[repeat(3,minmax(0,1fr))]',
  4: 'sm:grid-cols-[repeat(2,minmax(0,1fr))] lg:grid-cols-[repeat(4,minmax(0,1fr))]',
  5: 'sm:grid-cols-[repeat(2,minmax(0,1fr))] lg:grid-cols-[repeat(5,minmax(0,1fr))]',
};

export function kpiColumnsFor(count: number): KpiGridColumns {
  if (count <= 2) return 2;
  if (count >= 5) return 5;
  return count as KpiGridColumns;
}

export function KpiGrid({
  columns = 4,
  children,
  className,
  label,
}: {
  columns?: KpiGridColumns;
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div
      aria-label={label}
      className={cn(
        'grid w-full auto-rows-fr grid-cols-1 items-stretch gap-4',
        COLUMNS[columns],
        '[&>*]:h-full [&>*]:min-w-0 [&>*]:w-full',
        className,
      )}
    >
      {children}
    </div>
  );
}
