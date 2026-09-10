'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';
import {
  TeamTableCell,
  TeamTableDataRow,
  TeamTableHeadCell,
  TeamTableHeadRow,
  teamTableDataRowClass,
} from '@/features/team/TeamTablePanel';
import { CardHeading } from '@/components/analytics/analyticsUi';
import { cn } from '@/lib/utils';

export const PEOPLE_TABLE_PAGE_SIZE = 8;

/** Fixed body height ≈ 8 compact rows so tables don’t grow with the dataset. */
export const PEOPLE_TABLE_BODY_CLASS =
  'h-[min(360px,52vh)] min-h-[360px] overflow-y-auto overflow-x-auto';

/**
 * Exact Branches catalog table chrome:
 * rounded-[12px] · border line2 · bg --s2 · no inner card heading.
 */
export const OWNER_TABLE_SHELL_CLASS =
  'overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]';

/** Same pagination strip as BranchCatalogSection. */
export const OWNER_TABLE_PAGINATION_CLASS =
  'rounded-none border-t border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[14px] sm:px-5 [&_button]:h-10 [&_button]:text-[14px] [&_p]:text-[14px]';

export type PeopleKpi = {
  title: string;
  value: string;
  caption: string;
  icon: LucideIcon;
  iconShell?: string;
  onClick?: () => void;
  selected?: boolean;
  valueClassName?: string;
  ariaLabel?: string;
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
            headerIconShellClassName={m.iconShell ?? WORKSPACE_KPI_ICON_SHELL.blue}
            motionDelayMs={i * 40}
            onClick={m.onClick}
            selected={m.selected}
            ariaLabel={m.onClick ? (m.ariaLabel ?? `Open ${m.title} breakdown`) : undefined}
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

/**
 * Owner analytics table — same visual language as Branches `BranchCatalogSection`:
 * title/toolbar sit above the bordered table; rows use AnimatedTableRow stagger.
 */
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
  /**
   * Branches table does not use an inner scroll viewport.
   * Keep false by default so owner tables match Branches height/feel.
   */
  scrollBody = false,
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
    <div className="space-y-3">
      {/* Section chrome outside the table — same pattern as Branches band title */}
      <div className="flex flex-col gap-3">
        <CardHeading
          icon={icon}
          iconShell={iconShell}
          title={title}
          subtitle={subtitle}
          action={action}
        />
        {toolbar ? (
          <div className="flex flex-wrap items-center gap-2.5">{toolbar}</div>
        ) : null}
      </div>

      <section className={OWNER_TABLE_SHELL_CLASS}>
        <div
          className={cn(
            scrollBody ? PEOPLE_TABLE_BODY_CLASS : 'overflow-x-auto',
            bodyClassName,
          )}
        >
          <Table
            className={cn('text-left', minWidthClass)}
            containerClassName="overflow-visible"
          >
            <TableHeader>
              <TeamTableHeadRow>{columns}</TeamTableHeadRow>
            </TableHeader>
            {/* key=page remounts rows so Branches stagger replays on page change */}
            <TableBody key={page}>
              {totalItems === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={colSpan}
                    className="px-4 py-12 text-center text-[15px] text-[color:var(--t1)]/75"
                  >
                    {emptyContent ?? empty}
                  </TableCell>
                </TableRow>
              ) : (
                children
              )}
            </TableBody>
          </Table>
        </div>

        {totalPages > 1 || totalItems === 0 ? (
          <DataTablePagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={totalItems}
            itemsPerPage={pageSize}
            onPageChange={onPageChange}
            showWhenEmpty
            className={OWNER_TABLE_PAGINATION_CLASS}
          />
        ) : totalItems > 0 ? (
          <p className="border-t border-[color:var(--line2)] px-4 py-3.5 text-[14px] text-muted-foreground sm:px-5">
            Showing{' '}
            <span className="font-medium tabular-nums text-foreground">{totalItems}</span> of{' '}
            <span className="font-medium tabular-nums text-foreground">{totalItems}</span>
          </p>
        ) : null}
      </section>
    </div>
  );
}

export {
  TeamTableCell,
  TeamTableDataRow,
  TeamTableHeadCell,
  TeamTableHeadRow,
  teamTableDataRowClass,
};
