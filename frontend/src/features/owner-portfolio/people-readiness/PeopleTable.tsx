'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { DataTableToolbar } from '@/components/ui/data-table-toolbar';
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
  'sn-table-05 overflow-hidden rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]';

/** Pagination sits outside the bordered table, matching the table-05 footer. */
export const OWNER_TABLE_PAGINATION_CLASS = '';

export type PeopleKpi = {
  title: string;
  value: string;
  caption: string;
  icon: LucideIcon;
  iconShell?: string;
  onClick?: () => void;
  selected?: boolean;
  ariaLabel?: string;
  /** When false, caption uses stronger primary text (default muted). */
  priorMuted?: boolean;
};

export function PeopleKpiRow({
  metrics,
  /** From `lg`, fit every card in one row (for 4–5 catalog style KPIs). */
  singleRow,
}: {
  metrics: PeopleKpi[];
  singleRow?: boolean;
}) {
  const cols = singleRow
    ? metrics.length === 5
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
      : metrics.length === 4
        ? 'grid-cols-2 lg:grid-cols-4'
        : metrics.length === 3
          ? 'grid-cols-3'
          : 'grid-cols-2 lg:grid-cols-3'
    : metrics.length <= 3
      ? 'sm:grid-cols-3'
      : metrics.length === 4
        ? 'sm:grid-cols-2 xl:grid-cols-4'
        : 'sm:grid-cols-2 xl:grid-cols-3';

  const compact = singleRow && metrics.length >= 4;

  return (
    <section aria-label="Key metrics" className="shrink-0 min-w-0">
      <div className={cn('grid grid-cols-1 gap-2 sm:gap-3 lg:gap-2.5', cols)}>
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
            density={compact ? 'compact' : 'default'}
            onClick={m.onClick}
            selected={m.selected}
            ariaLabel={m.onClick ? (m.ariaLabel ?? `Open ${m.title} breakdown`) : undefined}
          />
        ))}
      </div>
    </section>
  );
}

export function usePeoplePagedRows<T>(rows: T[], initialPageSize = PEOPLE_TABLE_PAGE_SIZE) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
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
    setPageSize,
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
  onPageSizeChange,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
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
  onPageSizeChange?: (size: number) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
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
        <DataTableToolbar
          onPageSizeChange={onPageSizeChange}
          onSearchChange={onSearchChange}
          pageSize={pageSize}
          search={searchValue}
          searchPlaceholder={searchPlaceholder}
        />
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
                    className="px-4 py-12 text-center text-sn-base text-[color:var(--t1)]/75"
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
      </section>

      <DataTablePagination
        currentPage={page}
        totalPages={totalPages}
        totalItems={totalItems}
        itemsPerPage={pageSize}
        onPageChange={onPageChange}
        showWhenEmpty
        className={OWNER_TABLE_PAGINATION_CLASS}
      />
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
