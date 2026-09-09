'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableHeadRow,
  teamTableDataRowClass,
} from '@/features/team/TeamTablePanel';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { CardHeading } from '@/components/analytics/analyticsUi';
import { cn } from '@/lib/utils';

export const PEOPLE_TABLE_PAGE_SIZE = 8;

/** Fixed body height ≈ 8 compact rows so tables don’t grow with the dataset. */
export const PEOPLE_TABLE_BODY_CLASS =
  'h-[min(360px,52vh)] min-h-[360px] overflow-y-auto overflow-x-auto';

export type PeopleKpi = {
  title: string;
  value: string;
  caption: string;
  icon: LucideIcon;
  iconShell?: string;
  onClick?: () => void;
  selected?: boolean;
  valueClassName?: string;
  /** When false, caption uses stronger primary text (default muted). */
  priorMuted?: boolean;
};

export function PeopleKpiRow({ metrics }: { metrics: PeopleKpi[] }) {
  const cols =
    metrics.length <= 3
      ? 'sm:grid-cols-3'
      : metrics.length === 4
        ? 'sm:grid-cols-2 xl:grid-cols-4'
        : 'sm:grid-cols-2 xl:grid-cols-3';

  return (
    <section aria-label="Key metrics" className="shrink-0">
      <div className={cn('grid grid-cols-1 gap-3 sm:gap-4', cols)}>
        {metrics.map((m, i) => (
          <WorkspaceKpiStatisticCard
            key={m.title}
            title={m.title}
            valueDisplay={m.value}
            comparisonLead=""
            priorDisplay={m.caption}
            priorMuted={m.priorMuted ?? true}
            headerIcon={m.icon}
            headerIconShellClassName={m.iconShell ?? WORKSPACE_KPI_ICON_SHELL.neutral}
            motionDelayMs={i * 40}
            onClick={m.onClick}
            selected={m.selected}
            ariaLabel={m.onClick ? `Filter by ${m.title}` : undefined}
            valueClassName={m.valueClassName}
          />
        ))}
      </div>
    </section>
  );
}

export function usePeoplePagedRows<T>(rows: T[], pageSize = PEOPLE_TABLE_PAGE_SIZE) {
  const [page, setPage] = useState(1);
  const totalItems = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize) || 1);

  useEffect(() => {
    setPage(1);
  }, [totalItems, pageSize]);

  const safePage = Math.min(Math.max(1, page), totalPages);
  const slice = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return rows.slice(start, start + pageSize);
  }, [rows, safePage, pageSize]);

  return {
    page: safePage,
    setPage,
    totalPages,
    totalItems,
    pageSize,
    slice,
  };
}

export function PeoplePagedTableShell({
  icon,
  iconShell,
  title,
  subtitle,
  action,
  toolbar,
  columns,
  colSpan,
  empty,
  emptyContent,
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  minWidthClass = 'min-w-[760px]',
  bodyClassName,
  /** When false, table height follows rows (no inner scroll). Default true. */
  scrollBody = true,
  children,
}: {
  icon: LucideIcon;
  iconShell?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  /** Full-width controls row under the heading (filters, search, chips). */
  toolbar?: ReactNode;
  columns: ReactNode;
  colSpan: number;
  empty: string;
  /** Optional rich empty UI; when set with totalItems===0, replaces the plain string cell. */
  emptyContent?: ReactNode;
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  minWidthClass?: string;
  bodyClassName?: string;
  scrollBody?: boolean;
  children: ReactNode;
}) {
  return (
    <PeoplePanel padded={false} className="overflow-hidden">
      <div className="border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
        <CardHeading
          icon={icon}
          iconShell={iconShell}
          title={title}
          subtitle={subtitle}
          action={action}
        />
      </div>
      {toolbar ? (
        <div className="flex flex-wrap items-center gap-2.5 border-b border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-5 py-3 sm:px-6">
          {toolbar}
        </div>
      ) : null}
      <div
        className={cn(
          scrollBody
            ? PEOPLE_TABLE_BODY_CLASS
            : 'overflow-x-auto',
          bodyClassName,
        )}
      >
        <table className={cn('w-full border-collapse text-left text-[13px]', minWidthClass)}>
          <thead
            className={cn(
              'border-b border-[color:var(--line2)] bg-[color:var(--s2)]',
              scrollBody && 'sticky top-0 z-10',
            )}
          >
            <TeamTableHeadRow>{columns}</TeamTableHeadRow>
          </thead>
          <tbody>
            {totalItems === 0 ? (
              <tr>
                <td colSpan={colSpan} className="px-2 py-2 text-[13px] text-[color:var(--t2)]">
                  {emptyContent ?? <p className="px-3 py-12 text-center">{empty}</p>}
                </td>
              </tr>
            ) : (
              children
            )}
          </tbody>
        </table>
      </div>
      <div className="border-t border-[color:var(--line2)] bg-[color:var(--s2)]/55">
        {totalPages > 1 || totalItems === 0 ? (
          <DataTablePagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={totalItems}
            itemsPerPage={pageSize}
            onPageChange={onPageChange}
            showWhenEmpty
            className="rounded-none border-0 bg-transparent px-4 py-3 text-[13px] sm:px-5 [&_button]:h-9 [&_button]:text-[13px] [&_p]:text-[13px]"
          />
        ) : (
          <p className="px-4 py-3.5 text-[13px] text-muted-foreground sm:px-5">
            Showing{' '}
            <span className="font-medium tabular-nums text-foreground">{totalItems}</span> of{' '}
            <span className="font-medium tabular-nums text-foreground">{totalItems}</span>
          </p>
        )}
      </div>
    </PeoplePanel>
  );
}

export { TeamTableCell, TeamTableHeadCell, teamTableDataRowClass };
