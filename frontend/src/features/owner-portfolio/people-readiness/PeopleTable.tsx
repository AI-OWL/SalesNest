'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { DataTableToolbar } from '@/components/ui/data-table-toolbar';
import { WorkspaceKpiMetricStrip } from '@/components/analytics/ui/workspaceMetricStrip';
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
import { AdminBlock } from '@/components/analytics/adminPage/adminAnalyticsShared';
import type { MetricExplain } from '@/components/ui/metric-detail-panel';
import { enrichOwnerKpiChart } from '@/features/owner-portfolio/ownerKpiSparkline';
import { cn } from '@/lib/utils';

export const PEOPLE_TABLE_PAGE_SIZE = 8;

/** Fixed body height ≈ 8 compact rows so tables don’t grow with the dataset. */
export const PEOPLE_TABLE_BODY_CLASS =
  'h-[min(360px,52vh)] min-h-[360px] overflow-y-auto overflow-x-auto';

/**
 * Exact Branches catalog table chrome:
 * rounded-[12px] · border line2 · bg --s2 · no inner card heading.
 */
/** Matches admin `AdminDetailTable` surface (`--s1` fill). */
export const OWNER_TABLE_SHELL_CLASS =
  'sn-table-05 overflow-hidden rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)]';

/** Pagination sits outside the bordered table, matching the table-05 footer. */
export const OWNER_TABLE_PAGINATION_CLASS = '';

export type PeopleKpi = {
  title: string;
  value: string;
  caption?: string;
  icon: LucideIcon;
  iconShell?: string;
  delta?: number | null;
  deltaSuffix?: string;
  invertDelta?: boolean;
  loading?: boolean;
  onClick?: () => void;
  selected?: boolean;
  trend?: number[];
  progress?: number;
  info?: string;
  explain?: MetricExplain;
  /** @deprecated Caption styling matches workspace admin StatCard. */
  priorMuted?: boolean;
  /** @deprecated StatCard uses title for tooltips. */
  ariaLabel?: string;
};

export function PeopleKpiRow({
  metrics,
  /** @deprecated Layout matches workspace admin KpiGrid. */
  singleRow: _singleRow,
  loading = false,
  showCharts = false,
  cardDensity = 'compact',
}: {
  metrics: PeopleKpi[];
  singleRow?: boolean;
  /** When true, every metric renders the statistic-card skeleton. */
  loading?: boolean;
  /** When false, KPI tiles omit sparklines and progress meters. */
  showCharts?: boolean;
  cardDensity?: 'default' | 'compact';
}) {
  return (
    <div className="shrink-0 min-w-0">
      <WorkspaceKpiMetricStrip
        variant="card"
        cardDensity={cardDensity}
        metrics={metrics.map((m) => {
          const chart = showCharts
            ? enrichOwnerKpiChart({
                value: m.value,
                delta: m.delta,
                invertDelta: m.invertDelta,
                trend: m.trend,
                progress: m.progress,
              })
            : null;
          return {
            title: m.title,
            value: m.value,
            caption: m.caption,
            icon: m.icon,
            iconShell: m.iconShell,
            delta: m.delta,
            deltaSuffix: m.deltaSuffix,
            invertDelta: m.invertDelta,
            trend: chart?.trend,
            progress: chart?.progress,
            info: m.info,
            explain: m.explain,
            active: m.selected,
            onClick: m.onClick,
            loading: loading || m.loading,
          };
        })}
      />
    </div>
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
  /** Admin analytics section chrome (`AdminBlock` + table surface). */
  adminChrome = true,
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
  adminChrome?: boolean;
  children: ReactNode;
}) {
  const tableBlock = (
    <>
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
    </>
  );

  if (adminChrome) {
    return (
      <AdminBlock title={title} subtitle={subtitle} action={action}>
        <div className="space-y-3">{tableBlock}</div>
      </AdminBlock>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3">
        <CardHeading
          icon={icon}
          iconShell={iconShell}
          title={title}
          subtitle={subtitle}
          action={action}
        />
      </div>
      {tableBlock}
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
