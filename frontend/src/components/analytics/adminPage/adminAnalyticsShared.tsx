'use client';

import type { LucideIcon } from 'lucide-react';
import { ArrowDown, ArrowUp, BarChart2 } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { type MouseEvent, type ReactNode, useEffect, useMemo, useState } from 'react';
import {
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  A_FOCUS,
  A_META,
  AnalyticsCard,
  CardHeading,
  CHART_H,
  ChartTooltip,
  ToneChip,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import { accentFromIconShell } from '@/components/analytics/analyticsAccent';
import { AnalyticsKpiDrawer, type AnalyticsKpiPart } from '@/components/analytics/adminPage/AnalyticsKpiDrawer';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { KpiGrid, kpiColumnsFor } from '@/components/analytics/ui/KpiGrid';
import { Reveal } from '@/components/analytics/ui/Reveal';
import { Skeleton } from '@/components/analytics/ui/Skeleton';
import { StatCard, type StatTone } from '@/components/analytics/ui/StatCard';
import {
  ANALYTICS_CARD,
  MOTION,
  resolveRevealTiming,
  staggerDelay,
  useAnalyticsMotion,
  useReducedMotionPref,
} from '@/components/analytics/ui/motion';
import {
  WorkspaceKpiStatisticCard,
  type WorkspaceKpiStatisticTone,
} from '@/components/ui/statistics-card-1';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { DataTableToolbar } from '@/components/ui/data-table-toolbar';
import { cn } from '@/lib/utils';

/**
 * Analytics rhythm aligned with Learning Analytics / Manager Standup:
 * clear hierarchy, breathing room, shared enterprise surfaces.
 */
export const ADMIN_DENSE_GAP = 'gap-4';
export const ADMIN_DENSE_STACK = 'space-y-6 sm:space-y-7';
export const ADMIN_DENSE_PANEL = cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6');
export const ADMIN_DENSE_PANEL_TITLE =
  'text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]';
export const ADMIN_DENSE_PANEL_SUB = 'mt-1 text-sn-sm leading-relaxed text-[color:var(--t2)]';
export const ADMIN_STICKY_FILTER =
  'sticky top-0 z-40 -mx-5 border-b border-[color:var(--line2)] bg-[color:var(--bg)]/95 px-5 py-3 backdrop-blur-md sm:-mx-7 sm:px-7 sm:py-3.5';

/** Uppercase labels on admin analytics panels (readable on dark surfaces). */
export const ADMIN_EYEBROW =
  'text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]';
export const ADMIN_MICRO_LABEL =
  'text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]';
export const ADMIN_MUTED = 'text-[color:var(--t2)]';
export const ADMIN_BODY =
  'text-sn-sm leading-relaxed text-[color:color-mix(in_oklab,var(--t1)_84%,var(--t2))]';
export const ADMIN_CHART_TICK = 'var(--t2)';
export const ADMIN_SECTION_TITLE =
  'text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]';

/**
 * Admin analytics table — Origin / 21st.dev data-grid language:
 * muted header, quiet borders, soft hover, optional selected row, light footer.
 */
const ADMIN_TABLE_SURFACE = cn(
  'sn-table-05 overflow-hidden rounded-lg',
  'border border-[color:var(--line2)]',
  'bg-[color:var(--s1)]',
);
const ADMIN_TABLE_SURFACE_EMBEDDED = cn(
  'overflow-hidden rounded-[10px]',
  'border border-[color:var(--line)]',
  'bg-[color:color-mix(in_oklab,var(--s2)_35%,var(--s1))]',
);
const ADMIN_TABLE_TOOLBAR = cn(
  'flex flex-wrap items-center gap-3 border-b',
  'border-[color:var(--line2)]',
  'bg-[color:color-mix(in_oklab,var(--s2)_70%,var(--s1))] px-3.5 py-2.5 sm:px-4',
);
/** Filters and search sit on the page, with no enclosing strip. */
const ADMIN_TABLE_TOOLBAR_BARE = 'flex flex-wrap items-center gap-3 bg-transparent';
const ADMIN_TABLE_HEAD = cn(
  'sticky top-0 z-10 border-b',
  'border-[color:var(--line2)]',
  'bg-[color:color-mix(in_oklab,var(--s2)_88%,var(--s1))]',
);
const ADMIN_TABLE_HEAD_CELL = cn(
  'h-12 px-4 align-middle',
  'text-sm font-medium normal-case tracking-normal text-muted-foreground',
);
const ADMIN_TABLE_BODY_CELL = cn(
  'p-4 align-middle',
  'text-sm leading-[1.4] text-[color:var(--t2)]',
);
const ADMIN_TABLE_BODY_CELL_DENSE = cn(
  'px-3.5 py-2.5 align-middle sm:px-4',
  'text-sn-sm leading-[1.35] text-[color:var(--t2)]',
);
const ADMIN_TABLE_BODY_CELL_TIGHT = cn(
  'px-3 py-2 align-middle',
  'text-sn-sm leading-[1.3] text-[color:var(--t2)]',
);
const ADMIN_TABLE_HEAD_CELL_DENSE = cn(
  'h-9 px-3.5 align-middle sm:px-4',
  'text-sn-xs font-medium tracking-[0.02em] text-[color:var(--t2)]',
);
const ADMIN_TABLE_HEAD_CELL_TIGHT = cn(
  'h-8 px-3 align-middle',
  'text-sn-xs font-medium tracking-[0.02em] text-[color:var(--t2)]',
);
const ADMIN_TABLE_ROW = cn(
  'group/row border-b last:border-b-0',
  'border-[color:var(--line2)]',
  'transition-colors duration-125 hover:bg-muted/50',
);
const ADMIN_TABLE_ROW_INTERACTIVE = cn(
  'cursor-pointer',
  'hover:bg-[color:color-mix(in_oklab,var(--s2)_70%,transparent)]',
  'focus-visible:outline-none focus-visible:bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))]',
  'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--blue)]/25',
);
const ADMIN_TABLE_ROW_SELECTED = cn(
  'bg-muted',
  'hover:bg-muted/80',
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
  tooltipExtraLinesKey,
}: {
  data: object[];
  children: ReactNode;
  yWidth?: number;
  xDomain?: [number, number];
  xAllowDecimals?: boolean;
  tooltipSuffix?: string;
  tooltipValueLabel?: string;
  tooltipTitleKey?: string;
  tooltipExtraLinesKey?: string;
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
              extraLinesKey={tooltipExtraLinesKey}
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
  'h-10 min-w-[13.5rem] rounded-[12px] border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm font-semibold text-[color:var(--t1)] shadow-[0_1px_0_rgba(0,0,0,0.04)] hover:bg-[color:var(--s2)]';

export const SELECT_TRIGGER_COMPACT =
  'h-10 w-full min-w-0 rounded-[12px] border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 text-sn-sm font-medium text-[color:var(--t1)] shadow-none hover:bg-[color:var(--s2)]';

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
      <span className={ADMIN_EYEBROW}>{label}</span>
      {children}
    </div>
  );
}

export type AdminMetricReport = {
  why: string;
  parts: AnalyticsKpiPart[];
  ramp: string;
};

export type AdminMetric = {
  title: string;
  value: string;
  caption: string;
  icon: LucideIcon;
  iconShell?: string;
  captionWrap?: boolean;
  delta?: number | null;
  deltaSuffix?: string;
  invertDelta?: boolean;
  report?: AdminMetricReport;
};

function metricDeltaTone(
  delta: number | null | undefined,
  invert?: boolean,
): WorkspaceKpiStatisticTone {
  if (delta == null || Number.isNaN(delta) || delta === 0) return 'neutral';
  const up = delta > 0;
  const good = invert ? !up : up;
  return good ? 'up' : 'down';
}

function formatMetricDelta(delta: number | null | undefined, suffix = ''): string | undefined {
  if (delta == null || Number.isNaN(delta)) return undefined;
  if (delta === 0) return `0${suffix}`;
  return `${delta > 0 ? '+' : ''}${delta}${suffix}`;
}

function metricAttention(shell?: string): StatTone {
  const value = shell ?? '';
  if (value.includes('red')) return 'risk';
  if (value.includes('orange') || value.includes('amber') || value.includes('yellow')) return 'watch';
  return 'default';
}

function heroProgress(metric: AdminMetric): number {
  const pct = metric.value.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pct) return Math.max(0, Math.min(100, Number(pct[1])));
  const ratio = metric.value.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (ratio) {
    const den = Number(ratio[2]);
    if (!den) return 0;
    return Math.max(0, Math.min(100, Math.round((Number(ratio[1]) / den) * 100)));
  }
  const plain = Number(metric.value.replace(/,/g, ''));
  if (Number.isFinite(plain) && plain >= 0 && plain <= 100 && /score|health/i.test(metric.title)) {
    return plain;
  }
  return 0;
}

function heroIndexFor(metrics: AdminMetric[]) {
  const match = metrics.findIndex((metric) => {
    const title = metric.title.toLowerCase();
    if (title.includes('drop') || title.includes('at risk') || title.includes('gap')) return false;
    return /%/.test(metric.value) || /health|score|success/.test(title);
  });
  return match >= 0 ? match : 0;
}

function heroStatus(metric: AdminMetric, progress: number) {
  if (metric.value.trim() === '0' || metric.value.trim() === '0%') {
    return metric.caption || 'none yet';
  }
  if (progress === 0 && /%/.test(metric.value)) return metric.caption || 'none started yet';
  return metric.caption;
}

/** Executive KPI strip — shared by all five analytics sections. */
export function AdminMetricRow({ metrics }: { metrics: AdminMetric[] }) {
  const [openTitle, setOpenTitle] = useState<string | null>(null);
  const open = metrics.find((metric) => metric.title === openTitle) ?? null;
  const heroIndex = heroIndexFor(metrics);

  return (
    <section aria-label="Key metrics" className="w-full min-w-0">
      <KpiGrid columns={kpiColumnsFor(metrics.length)} label="Key metrics">
        {metrics.map((m, i) => {
          const featured = i === heroIndex;
          const progress = featured ? heroProgress(m) : null;
          return (
            <Reveal key={m.title} delay={staggerDelay(MOTION.delayKpi, i, MOTION.staggerKpi)} stretch>
            <StatCard
              cardDelaySeconds={staggerDelay(MOTION.delayKpi, i, MOTION.staggerKpi)}
              title={m.title}
              value={m.value}
              hint={featured && progress != null ? heroStatus(m, progress) : m.caption}
              delta={m.delta}
              deltaSuffix={m.deltaSuffix}
              invertDelta={m.invertDelta}
              icon={m.icon}
              tone={metricAttention(m.iconShell)}
              highlight={featured}
              progress={progress}
              active={openTitle === m.title}
              onClick={() => setOpenTitle((current) => (current === m.title ? null : m.title))}
            />
            </Reveal>
          );
        })}
      </KpiGrid>
      <AnalyticsKpiDrawer
        open={open != null}
        onClose={() => setOpenTitle(null)}
        title={open?.title ?? ''}
        value={open?.value ?? ''}
        why={open?.report?.why ?? open?.caption ?? ''}
        parts={open?.report?.parts ?? []}
        ramp={open?.report?.ramp ?? 'Open the chart below for the next step.'}
      />
    </section>
  );
}

export const ADMIN_TWO_COL_GRID = cn('grid grid-cols-1 xl:grid-cols-2 xl:items-stretch', ADMIN_DENSE_GAP);
export const ADMIN_SPLIT_3_2_GRID = cn('grid grid-cols-1 xl:grid-cols-5 xl:items-stretch', ADMIN_DENSE_GAP);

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
      className="inline-flex shrink-0 flex-wrap gap-1 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]/45 p-1"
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
              'rounded-[10px] px-4 py-2.5 text-sn-sm font-semibold transition-all',
              A_FOCUS,
              active
                ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
            )}
          >
            {tab.label}
            {tab.count != null && tab.count > 0 ? (
              <span className={cn('ml-1.5 tabular-nums text-sn-xs font-medium', ADMIN_MUTED)}>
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
        <li key={item.label} className="inline-flex items-center gap-1.5 text-sn-xs text-[color:var(--t2)]">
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
  icon,
  iconShell,
}: {
  title: string;
  subtitle?: string;
  legend?: { label: string; color: string }[];
  children: ReactNode;
  footer?: ReactNode;
  height?: keyof typeof CHART_H;
  icon?: LucideIcon;
  iconShell?: string;
}) {
  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col" padded>
      <CardHeading
        title={title}
        subtitle={subtitle}
        icon={icon ?? BarChart2}
        iconShell={iconShell ?? WORKSPACE_KPI_ICON_SHELL.neutral}
      />
      {legend?.length ? (
        <div className="mt-4 shrink-0">
          <ChartLegend items={legend} />
        </div>
      ) : null}
      <div className={cn('shrink-0', legend?.length ? 'mt-2' : 'mt-5', CHART_H[height])}>{children}</div>
      {footer ? <div className="mt-4 shrink-0">{footer}</div> : null}
    </AnalyticsCard>
  );
}

export function AdminSurfacePanel({
  title,
  subtitle,
  icon,
  iconShell,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  iconShell?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <AnalyticsCard className={cn('flex min-w-0 flex-col', className)} padded>
      <CardHeading
        title={title}
        subtitle={subtitle}
        icon={icon}
        iconShell={iconShell}
        action={action}
      />
      <div className="mt-5 flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
    </AnalyticsCard>
  );
}

export function AdminBlock({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('relative z-0 flex min-h-0 min-w-0 flex-col gap-4', className)}>
      <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <h2 className={ADMIN_SECTION_TITLE}>{title}</h2>
        </div>
        {action ? (
          <div className="w-full shrink-0 sm:w-auto sm:max-w-[280px] sm:pt-0.5">{action}</div>
        ) : null}
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

export type AdminTableRow = {
  key: string;
  cells: ReactNode[];
  onClick?: () => void;
  /** Highlights the row (Origin selected-row pattern). */
  selected?: boolean;
};

export type AdminTableColumn =
  | string
  | {
      label: string;
      align?: 'left' | 'right' | 'center';
      className?: string;
    };

function normalizeAdminTableColumn(column: AdminTableColumn, index: number) {
  if (typeof column === 'string') {
    return { label: column, align: 'left' as const, className: undefined, key: `${column}-${index}` };
  }
  return {
    label: column.label,
    align: column.align ?? ('left' as const),
    className: column.className,
    key: `${column.label}-${index}`,
  };
}

function adminCellText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(adminCellText).join(' ');
  if (typeof node === 'object' && node !== null && 'props' in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return adminCellText(props?.children);
  }
  return '';
}

export function AdminDetailTable({
  columns,
  rows,
  empty,
  scrollable = false,
  primaryColumn = 0,
  density = 'default',
  className,
  fillHeight = false,
  toolbar,
  footerLabel,
  variant = 'default',
  bareToolbar = false,
  builtinSearch = true,
  rowEntranceDelay = MOTION.delayTables,
}: {
  columns: AdminTableColumn[];
  rows: AdminTableRow[];
  empty: string;
  scrollable?: boolean;
  primaryColumn?: number;
  density?: 'default' | 'compact' | 'tight';
  className?: string;
  /** Stretch to parent height; scroll inside instead of growing with row count. */
  fillHeight?: boolean;
  /** Optional filter / search bar above the grid (21st.dev data-table pattern). */
  toolbar?: ReactNode;
  /** Drop the toolbar card so filters and search sit on the page background. */
  bareToolbar?: boolean;
  /** Shared “Search...” field above a custom toolbar. Off when the table has its own search. */
  builtinSearch?: boolean;
  /** Base delay for staggered row entrance */
  rowEntranceDelay?: number;
  /** Override footer copy; defaults to “N rows”. */
  footerLabel?: string;
  /** Nested tables under a parent table use a lighter shell. */
  variant?: 'default' | 'embedded';
}) {
  const normalizedColumns = columns.map(normalizeAdminTableColumn);
  const dense = density === 'compact' || density === 'tight';
  const tight = density === 'tight';
  const headCell = tight
    ? ADMIN_TABLE_HEAD_CELL_TIGHT
    : dense
      ? ADMIN_TABLE_HEAD_CELL_DENSE
      : ADMIN_TABLE_HEAD_CELL;
  const bodyCell = tight
    ? ADMIN_TABLE_BODY_CELL_TIGHT
    : dense
      ? ADMIN_TABLE_BODY_CELL_DENSE
      : ADMIN_TABLE_BODY_CELL;

  const [query, setQuery] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const motionCtx = useAnalyticsMotion();
  const reduceMotion = useReducedMotionPref();

  const filteredRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      row.cells.some((cell) => adminCellText(cell).toLowerCase().includes(needle)),
    );
  }, [query, rows]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize) || 1);
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pageRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    setPage(1);
  }, [query, pageSize]);

  return (
    <div className={cn('space-y-4', fillHeight && 'flex h-full min-h-[280px] flex-col', className)}>
      <DataTableToolbar
        onPageSizeChange={setPageSize}
        onSearchChange={builtinSearch ? setQuery : undefined}
        pageSize={pageSize}
        search={query}
        searchPlaceholder="Search..."
      />
      {toolbar ? (
        <div className={bareToolbar ? ADMIN_TABLE_TOOLBAR_BARE : ADMIN_TABLE_TOOLBAR}>{toolbar}</div>
      ) : null}

      <div
        className={cn(
          variant === 'embedded' ? ADMIN_TABLE_SURFACE_EMBEDDED : ADMIN_TABLE_SURFACE,
          fillHeight && 'flex min-h-0 flex-1 flex-col',
        )}
      >
      {filteredRows.length === 0 ? (
        <div className="flex min-h-[7.5rem] flex-1 flex-col items-center justify-center gap-1 px-5 py-10 text-center">
          <p className="text-sm font-medium tracking-[-0.01em] text-[color:var(--t1)]">
            No results.
          </p>
          <p className="max-w-[40ch] text-sm leading-relaxed text-muted-foreground">
            {rows.length === 0 ? empty : 'No results.'}
          </p>
        </div>
      ) : (
        <div
          className={cn(
            'overflow-x-auto',
            fillHeight && 'min-h-0 flex-1 overflow-y-auto',
            scrollable && !fillHeight && 'max-h-[min(480px,64vh)] overflow-y-auto',
          )}
        >
            <table
              aria-label={footerLabel}
              className={cn(
                'sn-table-05 w-full border-collapse text-left text-sm',
                dense ? 'min-w-[480px]' : 'min-w-[600px]',
              )}
            >
              <thead className={ADMIN_TABLE_HEAD}>
                <tr className="hover:bg-transparent">
                  {normalizedColumns.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className={cn(
                        headCell,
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
                {pageRows.map((row, rowIndex) => {
                  const rowDelay = rowEntranceDelay + rowIndex * MOTION.staggerRow;
                  const timing = resolveRevealTiming(motionCtx, reduceMotion, rowDelay);
                  return (
                  <motion.tr
                    key={row.key}
                    data-state={row.selected ? 'selected' : undefined}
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
                    aria-selected={row.selected || undefined}
                    initial={timing.active ? { opacity: 0, y: 12 } : false}
                    animate={{ opacity: 1, y: 0 }}
                    transition={
                      timing.active
                        ? {
                            opacity: {
                              duration: timing.opacityDuration,
                              delay: timing.delay,
                              ease: 'easeOut',
                            },
                            y: { duration: timing.yDuration, delay: timing.delay, ease: MOTION.ease },
                          }
                        : { duration: 0 }
                    }
                    className={cn(
                      ADMIN_TABLE_ROW,
                      row.onClick && ADMIN_TABLE_ROW_INTERACTIVE,
                      row.selected && ADMIN_TABLE_ROW_SELECTED,
                    )}
                  >
                    {row.cells.map((cell, i) => {
                      const column = normalizedColumns[i];
                      const align = column?.align ?? 'left';
                      const isPrimary = i === primaryColumn;
                      return (
                        <td
                          key={`${row.key}-${i}`}
                          className={cn(
                            bodyCell,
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
                  </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
      )}
      </div>
      <DataTablePagination
        currentPage={safePage}
        itemsPerPage={pageSize}
        onPageChange={setPage}
        showWhenEmpty={rows.length === 0}
        totalItems={filteredRows.length}
        totalPages={totalPages}
      />
    </div>
  );
}

/** Compact metric with inline bar — for advanced analytics grids. */
export function AdminPctCell({
  value,
  tone = 'info',
  warnBelow,
}: {
  value: number | null;
  tone?: AnalyticsTone;
  warnBelow?: number;
}) {
  if (value == null) {
    return <span className="text-[color:var(--t3)]">{ADMIN_EMPTY}</span>;
  }
  const barTone: AnalyticsTone =
    warnBelow != null && value < warnBelow ? (tone === 'info' ? 'amber' : tone) : tone;
  return (
    <div className="inline-flex min-w-[4.5rem] flex-col items-end gap-1">
      <span
        className={cn(
          'text-sn-sm font-semibold tabular-nums leading-none',
          warnBelow != null && value < warnBelow
            ? 'text-[color:var(--a)]'
            : 'text-[color:var(--t1)]',
        )}
      >
        {value}%
      </span>
      <span className="h-1 w-full max-w-[4.5rem] overflow-hidden rounded-full bg-[color:var(--s2)]">
        <span
          className="block h-full rounded-full transition-[width] duration-300"
          style={{
            width: `${Math.max(4, Math.min(100, value))}%`,
            background:
              barTone === 'amber' || barTone === 'red'
                ? 'var(--a)'
                : barTone === 'green'
                  ? 'var(--g)'
                  : 'var(--blue)',
          }}
        />
      </span>
    </div>
  );
}

/** Muted index / order cell. */
export function AdminIndexCell({ value }: { value: number | string }) {
  return (
    <span className="font-mono text-sn-xs tabular-nums tracking-wide text-[color:var(--t3)]">
      {typeof value === 'number' ? String(value).padStart(2, '0') : value}
    </span>
  );
}

/** Score chip with tone. */
export function AdminScoreCell({
  value,
  warnBelow = 70,
}: {
  value: number | null;
  warnBelow?: number;
}) {
  if (value == null) {
    return <span className="text-[color:var(--t3)]">{ADMIN_EMPTY}</span>;
  }
  const rounded = Math.round(value);
  const tone: AnalyticsTone =
    rounded < warnBelow ? 'amber' : rounded >= 85 ? 'green' : 'neutral';
  return (
    <ToneChip tone={tone} className="min-w-[2.75rem] justify-center tabular-nums">
      {rounded}
    </ToneChip>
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
        'text-sn-xs font-medium text-[color:var(--blue)]',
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

export function AdminDenseDelta({
  value,
  suffix = '',
  invert = false,
}: {
  value: number | null | undefined;
  suffix?: string;
  invert?: boolean;
}) {
  if (value == null || Number.isNaN(value)) {
    return <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">0{suffix}</span>;
  }
  if (value === 0) {
    return <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">0{suffix}</span>;
  }
  const up = value > 0;
  const good = invert ? !up : up;
  const Arrow = up ? ArrowUp : ArrowDown;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 text-sn-xs font-semibold tabular-nums',
        good ? 'text-[color:var(--g)]' : 'text-[color:var(--r)]',
      )}
    >
      <Arrow className="size-3.5" strokeWidth={2.5} aria-hidden />
      {up ? '+' : ''}
      {value}
      {suffix}
    </span>
  );
}

export function AdminDenseKpi({
  label,
  value,
  caption,
  captionWrap: _captionWrap,
  delta,
  deltaSuffix,
  invertDelta,
  spark: _spark,
  sparkStroke: _sparkStroke,
  active,
  onClick,
  hint,
  icon,
  iconShell,
}: {
  label: string;
  value: string;
  caption?: string;
  captionWrap?: boolean;
  delta?: number | null;
  deltaSuffix?: string;
  invertDelta?: boolean;
  spark?: Array<number | null | undefined>;
  sparkStroke?: string;
  active?: boolean;
  onClick?: () => void;
  hint?: string;
  icon?: LucideIcon;
  iconShell?: string;
}) {
  return (
    <WorkspaceKpiStatisticCard
      title={label}
      valueDisplay={value}
      deltaDisplay={formatMetricDelta(delta, deltaSuffix)}
      tone={metricDeltaTone(delta, invertDelta)}
      priorDisplay={caption ?? hint ?? ''}
      priorMuted
      headerIcon={icon ?? BarChart2}
      headerIconShellClassName={iconShell ?? WORKSPACE_KPI_ICON_SHELL.neutral}
      accent={accentFromIconShell(iconShell)}
      selected={active}
      onClick={onClick}
      ariaLabel={hint ? `${label}: ${value}. ${hint}` : `${label}: ${value}`}
    />
  );
}

function KpiSkeleton() {
  return (
    <div
      className={cn(
        ANALYTICS_CARD,
        'flex h-full min-h-[140px] w-full min-w-0 flex-col justify-between gap-3 overflow-hidden p-5',
      )}
    >
      <div className="flex h-8 items-start justify-between gap-3">
        <Skeleton width="42%" className="h-3.5" />
        <Skeleton className="size-8 rounded-[10px]" />
      </div>
      <Skeleton className="h-8 w-20" />
      <Skeleton width="70%" className="h-8" />
      <Skeleton className="h-9 w-full rounded-[8px]" />
    </div>
  );
}

export function AdminAnalyticsSkeleton({ section = 'team' }: { section?: string }) {
  const team = section === 'team';
  return (
    <div className={ADMIN_DENSE_STACK} aria-busy="true" aria-label="Loading analytics">
      <Skeleton className="h-11 w-full rounded-[12px]" />
      {team ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {Array.from({ length: 2 }, (_, i) => (
            <div key={i} className={cn(ANALYTICS_CARD, 'flex flex-col gap-3 p-5')}>
              <div className="flex items-center gap-3">
                <Skeleton className="size-9 rounded-full" />
                <Skeleton className="h-4 w-32" />
              </div>
              <Skeleton className="h-3 w-4/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
          ))}
        </div>
      ) : null}
      <KpiGrid columns={team ? 5 : 4} label="Loading key metrics">
        {Array.from({ length: team ? 5 : 4 }, (_, i) => (
          <KpiSkeleton key={i} />
        ))}
      </KpiGrid>
      <div className={cn('grid grid-cols-1 lg:grid-cols-2', ADMIN_DENSE_GAP)}>
        {Array.from({ length: 2 }, (_, i) => (
          <div key={i} className={ADMIN_DENSE_PANEL}>
            <Skeleton className="h-4 w-36" />
            <Skeleton className="mt-2 h-3 w-48" />
            <Skeleton className="mt-5 h-[220px] w-full rounded-lg" />
          </div>
        ))}
      </div>
      <div className={ADMIN_TABLE_SURFACE}>
        <div className={cn(ADMIN_TABLE_HEAD, 'px-5 py-3.5')}>
          <Skeleton className="h-3 w-28" />
        </div>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={cn(ADMIN_TABLE_ROW, 'flex items-center gap-4 px-5 py-3.5')}>
            <Skeleton className="h-3 w-[22%]" />
            <Skeleton className="h-3 w-[14%]" />
            <Skeleton className="h-3 w-[14%]" />
            <Skeleton className="h-3 w-[18%]" />
          </div>
        ))}
      </div>
    </div>
  );
}
