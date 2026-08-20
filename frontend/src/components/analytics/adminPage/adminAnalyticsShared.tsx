'use client';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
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
          tick={{ fill: 'var(--t3)', fontSize: 11 }}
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
  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>{children}</div>
  );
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
      <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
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
            motionDelayMs={i * 40}
            headerIcon={m.icon}
            headerIconShellClassName={KPI_SHELLS[i % KPI_SHELLS.length]}
          />
        ))}
      </div>
    </section>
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
    <AnalyticsCard className="min-w-0">
      <CardHeading title={title} subtitle={subtitle} />
      {legend?.length ? <div className="mt-4"><ChartLegend items={legend} /></div> : null}
      <div className={cn(legend?.length ? 'mt-2' : 'mt-5', CHART_H[height])}>{children}</div>
      {footer ? <div className="mt-3">{footer}</div> : null}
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
        {action ? <div className="shrink-0">{action}</div> : null}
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

export function AdminDetailTable({
  columns,
  rows,
  empty,
}: {
  columns: string[];
  rows: AdminTableRow[];
  empty: string;
}) {
  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
      {rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-[13px] text-[color:var(--t2)]">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/50 text-[11px] font-medium uppercase tracking-[0.05em] text-[color:var(--t3)]">
                {columns.map((c) => (
                  <th key={c} className="whitespace-nowrap px-5 py-2.5">
                    {c}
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
                  className={cn(
                    'border-b border-[color:var(--line2)] last:border-b-0',
                    row.onClick &&
                      cn(
                        'cursor-pointer transition-colors hover:bg-[color:var(--s2)]',
                        A_FOCUS,
                      ),
                  )}
                >
                  {row.cells.map((cell, i) => (
                    <td
                      key={`${row.key}-${i}`}
                      className={cn(
                        'px-5 py-3.5 align-middle text-[color:var(--t2)]',
                        i === 0 && 'font-medium text-[color:var(--t1)]',
                      )}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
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
      <div className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
        <div className="border-b border-[color:var(--line2)] px-5 py-3">
          <SkeletonBase width="28%" height={12} />
        </div>
        {Array.from({ length: 5 }, (_, i) => (
          <div
            key={i}
            className="flex items-center gap-6 border-b border-[color:var(--line2)] px-5 py-3 last:border-b-0"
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
