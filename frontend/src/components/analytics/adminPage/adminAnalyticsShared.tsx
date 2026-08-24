'use client';

import type { LucideIcon } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import {
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  A_FOCUS,
  AnalyticsCard,
  CardHeading,
  CHART_H,
  ChartTooltip,
  ToneChip,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { SkeletonBase } from '@/components/ui/skeletons/SkeletonBase';
import { cn } from '@/lib/utils';

/** Uppercase labels on admin analytics panels (readable on dark surfaces). */
export const ADMIN_EYEBROW =
  'text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]';
export const ADMIN_MICRO_LABEL =
  'text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]';
export const ADMIN_MUTED = 'text-[color:var(--t2)]';
export const ADMIN_BODY =
  'text-[13px] leading-relaxed text-[color:color-mix(in_oklab,var(--t1)_84%,var(--t2))]';
export const ADMIN_CHART_TICK = 'var(--t2)';

/** Admin analytics table — enterprise list styling (distinct from rep-facing Hatch Learn tables). */
const ADMIN_TABLE_SURFACE = cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden');
const ADMIN_TABLE_HEAD = cn(
  'sticky top-0 z-10 border-b border-[color:var(--line2)]',
  'bg-[color:color-mix(in_oklab,var(--s3)_92%,var(--s2))] backdrop-blur-sm',
);
const ADMIN_TABLE_HEAD_CELL = cn(
  'px-4 py-3 align-middle',
  'text-[11px] font-semibold tracking-[0.01em] text-[color:var(--t2)]',
);
const ADMIN_TABLE_BODY_CELL = cn(
  'px-4 py-3.5 align-middle',
  'text-[13px] leading-[1.45] text-[color:var(--t2)]',
);
const ADMIN_TABLE_ROW = cn(
  'border-b border-[color:var(--line2)] last:border-b-0',
  'transition-[background-color] duration-150',
);
const ADMIN_TABLE_ROW_INTERACTIVE = cn(
  'cursor-pointer hover:bg-[color:color-mix(in_oklab,var(--s2)_65%,transparent)]',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-inset',
);

/** Placeholder when a metric or table cell has no value. */
export const ADMIN_EMPTY = 'None';

export const ADMIN_BAR_TRACK = {
  fill: 'color-mix(in oklab, var(--line2) 72%, transparent)',
  radius: 8,
} as const;

const HBAR_CURSOR = {
  fill: 'color-mix(in oklab, var(--blue) 8%, transparent)',
};

export function AdminHBarChart({
  data,
  children,
  yWidth = 152,
  xDomain,
  xAllowDecimals = true,
  tooltipSuffix,
  tooltipValueLabel,
  tooltipTitleKey = 'full',
}: {
  data: object[];
  children: ReactNode;
  yWidth?: number;
  xDomain?: [number, number];
  xAllowDecimals?: boolean;
  tooltipSuffix?: string;
  tooltipValueLabel?: string;
  tooltipTitleKey?: string;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        layout="vertical"
        barCategoryGap="26%"
        barGap={5}
        margin={{ top: 4, right: 44, left: 0, bottom: 2 }}
      >
        <CartesianGrid
          stroke="var(--line2)"
          horizontal={false}
          strokeOpacity={0.55}
        />
        <XAxis
          type="number"
          domain={xDomain ?? ['auto', 'auto']}
          allowDecimals={xAllowDecimals}
          tick={{ fill: ADMIN_CHART_TICK, fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
        />
        <YAxis
          type="category"
          dataKey="name"
          width={yWidth}
          interval={0}
          tick={{ fill: 'var(--t2)', fontSize: 12 }}
          tickLine={false}
          axisLine={false}
          tickMargin={10}
        />
        <Tooltip
          cursor={HBAR_CURSOR}
          wrapperStyle={{ outline: 'none' }}
          content={
            <ChartTooltip
              suffix={tooltipSuffix}
              valueLabel={tooltipValueLabel}
              titleKey={tooltipTitleKey}
            />
          }
        />
        {children}
      </BarChart>
    </ResponsiveContainer>
  );
}

export const PANEL_MOTION = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.17, ease: [0.16, 1, 0.3, 1] as const },
};

export const SELECT_TRIGGER =
  'h-10 min-w-[13.5rem] rounded-[12px] border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[13px] font-semibold text-[color:var(--t1)] shadow-[0_1px_0_rgba(0,0,0,0.04)] hover:bg-[color:var(--s2)]';

export const SELECT_TRIGGER_COMPACT =
  'h-9 w-full min-w-0 rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[13px] font-medium text-[color:var(--t1)] shadow-none hover:bg-[color:var(--s2)]';

export function AdminAnalyticsToolbar({ children }: { children: ReactNode }) {
  return <div className="min-w-0">{children}</div>;
}

export function AdminToolbarField({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className={ADMIN_EYEBROW}>
        {label}
      </span>
      {children}
    </div>
  );
}

const KPI_SHELLS = [
  WORKSPACE_KPI_ICON_SHELL.sky,
  WORKSPACE_KPI_ICON_SHELL.violet,
  WORKSPACE_KPI_ICON_SHELL.orange,
  WORKSPACE_KPI_ICON_SHELL.yellow,
] as const;

export type AdminMetric = {
  title: string;
  value: string;
  caption: string;
  icon: LucideIcon;
  iconShell?: string;
  /** Allow caption to wrap (e.g. long skill names). */
  captionWrap?: boolean;
};

export function AdminMetricRow({ metrics }: { metrics: AdminMetric[] }) {
  return (
    <section aria-label="Key metrics" className="shrink-0">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {metrics.map((m, i) => (
          <WorkspaceKpiStatisticCard
            key={m.title}
            title={m.title}
            valueDisplay={m.value}
            comparisonLead=""
            priorDisplay={m.caption}
            priorClassName={m.captionWrap ? 'line-clamp-2 whitespace-normal' : undefined}
            motionDelayMs={i * 40}
            headerIcon={m.icon}
            headerIconShellClassName={m.iconShell ?? KPI_SHELLS[i % KPI_SHELLS.length]}
          />
        ))}
      </div>
    </section>
  );
}

/** Two-column analytics row — children stretch to equal height at xl+. */
export const ADMIN_TWO_COL_GRID = 'grid grid-cols-1 gap-4 xl:grid-cols-2 xl:items-stretch';

/** 3+2 split (e.g. chart + side panel) with equal row height at xl+. */
export const ADMIN_SPLIT_3_2_GRID = 'grid grid-cols-1 gap-4 xl:grid-cols-5 xl:items-stretch';

export function AdminSplitCol({
  span = 1,
  children,
  className,
}: {
  span?: 1 | 2 | 3;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex min-h-0 min-w-0 [&>*]:h-full [&>*]:w-full',
        span === 3 && 'xl:col-span-3',
        span === 2 && 'xl:col-span-2',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function AdminSectionTabList({
  label,
  tabs,
  activeId,
  onChange,
}: {
  label: string;
  tabs: { id: string; label: string; count?: number }[];
  activeId: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="inline-flex shrink-0 flex-wrap gap-1 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]/50 p-1"
    >
      {tabs.map((tab) => {
        const active = activeId === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              'rounded-[10px] px-4 py-2.5 text-[13px] font-semibold transition-all',
              A_FOCUS,
              active
                ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
            )}
          >
            {tab.label}
            {tab.count != null && tab.count > 0 ? (
              <span className={cn('ml-1.5 tabular-nums text-[12px] font-medium', ADMIN_MUTED)}>
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5">
      {items.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-1.5 text-[11px] text-[color:var(--t2)]">
          <span
            className="size-2 rounded-full ring-1 ring-[color:var(--line2)]"
            style={{ background: item.color }}
            aria-hidden
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export function AdminChartCard({
  title,
  subtitle,
  legend,
  children,
  footer,
  height = 'md',
}: {
  title: string;
  subtitle?: string;
  legend?: { label: string; color: string }[];
  children: ReactNode;
  footer?: ReactNode;
  height?: keyof typeof CHART_H;
}) {
  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col">
      <CardHeading title={title} subtitle={subtitle} />
      {legend?.length ? <div className="mt-4 shrink-0"><ChartLegend items={legend} /></div> : null}
      <div className={cn('shrink-0', legend?.length ? 'mt-2' : 'mt-5', CHART_H[height])}>{children}</div>
      {footer ? <div className="mt-3 shrink-0">{footer}</div> : null}
    </AnalyticsCard>
  );
}

export function AdminBlock({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">{title}</h2>
          {subtitle ? <p className="mt-1 max-w-[62ch] text-[12px] leading-relaxed text-[color:var(--t2)]">{subtitle}</p> : null}
        </div>
        {action ? <div className="w-full sm:w-auto sm:min-w-[320px]">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

export type AdminTableRow = {
  key: string;
  cells: ReactNode[];
  onClick?: () => void;
};

export type AdminTableColumn =
  | string
  | {
      label: string;
      align?: 'left' | 'right' | 'center';
      className?: string;
    };

function normalizeAdminTableColumn(column: AdminTableColumn) {
  if (typeof column === 'string') {
    return { label: column, align: 'left' as const, className: undefined };
  }
  return {
    label: column.label,
    align: column.align ?? ('left' as const),
    className: column.className,
  };
}

export function AdminDetailTable({
  columns,
  rows,
  empty,
  scrollable = false,
  primaryColumn = 0,
}: {
  columns: AdminTableColumn[];
  rows: AdminTableRow[];
  empty: string;
  /** Cap body height with sticky header for long rosters. */
  scrollable?: boolean;
  /** Column index for primary label styling (name, title, etc.). */
  primaryColumn?: number;
}) {
  const normalizedColumns = columns.map(normalizeAdminTableColumn);

  return (
    <div className={ADMIN_TABLE_SURFACE}>
      {rows.length === 0 ? (
        <div className="flex min-h-[8.5rem] flex-col items-center justify-center px-6 py-10 text-center">
          <p className={cn(ADMIN_MICRO_LABEL, 'mb-1.5')}>No data</p>
          <p className="max-w-[40ch] text-[13px] leading-relaxed text-[color:var(--t2)]">{empty}</p>
        </div>
      ) : (
        <>
          <div
            className={cn(
              'overflow-x-auto',
              scrollable && 'max-h-[min(480px,68vh)] overflow-y-auto',
            )}
          >
            <table className="w-full min-w-[560px] border-collapse text-left">
              <thead className={ADMIN_TABLE_HEAD}>
                <tr>
                  {normalizedColumns.map((column) => (
                    <th
                      key={column.label}
                      scope="col"
                      className={cn(
                        ADMIN_TABLE_HEAD_CELL,
                        'whitespace-nowrap',
                        column.align === 'right' && 'text-right',
                        column.align === 'center' && 'text-center',
                        column.align === 'left' && 'text-left',
                        column.className,
                      )}
                    >
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.key}
                    onClick={row.onClick}
                    onKeyDown={
                      row.onClick
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              row.onClick?.();
                            }
                          }
                        : undefined
                    }
                    tabIndex={row.onClick ? 0 : undefined}
                    className={cn(ADMIN_TABLE_ROW, row.onClick && ADMIN_TABLE_ROW_INTERACTIVE)}
                  >
                    {row.cells.map((cell, i) => {
                      const column = normalizedColumns[i];
                      const align = column?.align ?? 'left';
                      const isPrimary = i === primaryColumn;
                      return (
                        <td
                          key={`${row.key}-${i}`}
                          className={cn(
                            ADMIN_TABLE_BODY_CELL,
                            isPrimary && 'font-medium text-[color:var(--t1)]',
                            align === 'right' && 'text-right tabular-nums',
                            align === 'center' && 'text-center',
                            column?.className,
                          )}
                        >
                          {cell}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {scrollable && rows.length > 8 ? (
            <div className="border-t border-[color:var(--line2)] px-4 py-2 text-[11px] tabular-nums text-[color:var(--t2)]">
              {rows.length} rows
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export function AdminTableAction({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: (e: MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center rounded-md px-2.5',
        'text-[12px] font-medium text-[color:var(--blue)]',
        'transition-colors hover:bg-[color:var(--s2)]/80',
        A_FOCUS,
      )}
    >
      {children}
    </button>
  );
}

export function AdminPill({
  tone = 'neutral',
  children,
}: {
  tone?: AnalyticsTone;
  children: ReactNode;
}) {
  return <ToneChip tone={tone}>{children}</ToneChip>;
}

function KpiSkeleton() {
  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex min-h-[156px] flex-col justify-between p-5')}>
      <div className="flex items-start justify-between gap-3">
        <SkeletonBase width="55%" height={13} />
        <SkeletonBase width={36} height={36} className="rounded-xl" />
      </div>
      <SkeletonBase width={72} height={34} />
      <SkeletonBase width="70%" height={12} />
    </div>
  );
}

export function AdminAnalyticsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading analytics">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <KpiSkeleton key={i} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
            <SkeletonBase width="40%" height={16} />
            <SkeletonBase width="62%" height={12} className="mt-2" />
            <SkeletonBase width="100%" height={220} className="mt-6 rounded-lg" />
          </div>
        ))}
      </div>
      <div className={ADMIN_TABLE_SURFACE}>
        <div className={cn(ADMIN_TABLE_HEAD, 'px-4 py-3')}>
          <SkeletonBase width="28%" height={12} />
        </div>
        {Array.from({ length: 5 }, (_, i) => (
          <div
            key={i}
            className={cn(ADMIN_TABLE_ROW, 'flex items-center gap-6 px-4 py-3.5')}
          >
            <SkeletonBase width="22%" height={13} />
            <SkeletonBase width="14%" height={13} />
            <SkeletonBase width="14%" height={13} />
            <SkeletonBase width="18%" height={13} />
          </div>
        ))}
      </div>
    </div>
  );
}
