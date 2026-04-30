'use client';

import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  StackedNormalizedAreaChart,
  LinearXAxis,
  LinearXAxisTickSeries,
  LinearXAxisTickLabel,
  LinearYAxis,
  LinearYAxisTickSeries,
  StackedNormalizedAreaSeries,
  Line,
  Area,
  Gradient,
  GradientStop,
  GridlineSeries,
  Gridline,
} from 'reaviz';
import { cn } from '@/lib/utils';

interface ChartDataPoint {
  key: Date;
  data: number | null | undefined;
}

interface ChartSeries {
  key: string;
  data: ChartDataPoint[];
}

interface LegendItem {
  name: string;
  color: string;
}

interface MetricInfo {
  id: string;
  Icon: React.FC<{ className?: string; fill?: string }>;
  label: string;
  tooltip: string;
  value: string;
  TrendIcon: React.FC<{ baseColor: string; strokeColor: string; className?: string }>;
  trendBaseColor: string;
  trendStrokeColor: string;
  delay: number;
  iconFillColor?: string;
}

const DiamondAlertIcon: React.FC<{ className?: string; fill?: string }> = ({ className, fill = '#E84045' }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
    <path
      d="M9.92844 1.25411C9.32947 1.25895 8.73263 1.49041 8.28293 1.94747L1.92062 8.41475C1.02123 9.32885 1.03336 10.8178 1.94748 11.7172L8.41476 18.0795C9.32886 18.9789 10.8178 18.9667 11.7172 18.0526L18.0795 11.5861C18.979 10.6708 18.9667 9.18232 18.0526 8.28291L11.5853 1.92061C11.1283 1.47091 10.5274 1.24926 9.92844 1.25411ZM9.93901 2.49597C10.2155 2.49373 10.4926 2.59892 10.7089 2.81172L17.1762 9.17403C17.6087 9.59962 17.6139 10.2767 17.1884 10.7097L10.8261 17.1761C10.4005 17.6087 9.72379 17.614 9.29123 17.1884L2.82394 10.826C2.39139 10.4005 2.38613 9.72378 2.81174 9.29121L9.17404 2.82393C9.38684 2.60765 9.66256 2.4982 9.93901 2.49597ZM9.99028 5.40775C9.82481 5.41034 9.66711 5.47845 9.55178 5.59714C9.43645 5.71583 9.37289 5.87541 9.37505 6.04089V11.0409C9.37388 11.1237 9.38918 11.2059 9.42006 11.2828C9.45095 11.3596 9.4968 11.4296 9.55495 11.4886C9.6131 11.5476 9.6824 11.5944 9.75881 11.6264C9.83522 11.6583 9.91722 11.6748 10 11.6748C10.0829 11.6748 10.1649 11.6583 10.2413 11.6264C10.3177 11.5944 10.387 11.5476 10.4451 11.4886C10.5033 11.4296 10.5492 11.3596 10.58 11.2828C10.6109 11.2059 10.6262 11.1237 10.625 11.0409V6.04089C10.6261 5.95731 10.6105 5.87435 10.5789 5.79694C10.5474 5.71952 10.5006 5.64922 10.4415 5.59019C10.3823 5.53115 10.3119 5.48459 10.2344 5.45326C10.1569 5.42192 10.0739 5.40645 9.99028 5.40775ZM10 12.9159C9.77904 12.9159 9.56707 13.0037 9.41079 13.16C9.25451 13.3162 9.16672 13.5282 9.16672 13.7492C9.16672 13.9702 9.25451 14.1822 9.41079 14.3385C9.56707 14.4948 9.77904 14.5826 10 14.5826C10.2211 14.5826 10.433 14.4948 10.5893 14.3385C10.7456 14.1822 10.8334 13.9702 10.8334 13.7492C10.8334 13.5282 10.7456 13.3162 10.5893 13.16C10.433 13.0037 10.2211 12.9159 10 12.9159Z"
      fill={fill}
    />
  </svg>
);

const CircleAlertIcon: React.FC<{ className?: string; fill?: string }> = ({ className, fill = '#E84045' }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
    <path
      d="M10.0001 1.66663C5.40511 1.66663 1.66675 5.40499 1.66675 9.99996C1.66675 14.5949 5.40511 18.3333 10.0001 18.3333C14.5951 18.3333 18.3334 14.5949 18.3334 9.99996C18.3334 5.40499 14.5951 1.66663 10.0001 1.66663ZM10.0001 2.91663C13.9195 2.91663 17.0834 6.08054 17.0834 9.99996C17.0834 13.9194 13.9195 17.0833 10.0001 17.0833C6.08066 17.0833 2.91675 13.9194 2.91675 9.99996C2.91675 6.08054 6.08066 2.91663 10.0001 2.91663ZM9.99032 5.82434C9.82470 5.82693 9.66688 5.89515 9.55152 6.01401C9.43616 6.13288 9.37271 6.29267 9.37508 6.45829V10.625C9.37391 10.7078 9.38921 10.79 9.42009 10.8669C9.45098 10.9437 9.49683 11.0137 9.55498 11.0726C9.61313 11.1316 9.68243 11.1785 9.75884 11.2104C9.83525 11.2424 9.91725 11.2589 10.0001 11.2589C10.0829 11.2589 10.1649 11.2424 10.2413 11.2104C10.3177 11.1785 10.387 11.1316 10.4452 11.0726C10.5033 11.0137 10.5492 10.9437 10.5801 10.8669C10.611 10.79 10.6263 10.7078 10.6251 10.625V6.45829C10.6263 6.37464 10.6107 6.29160 10.5792 6.21409C10.5477 6.13658 10.5010 6.06618 10.4418 6.00706C10.3826 5.94794 10.3121 5.90130 10.2346 5.86992C10.1570 5.83853 10.0740 5.82303 9.99032 5.82434ZM10.0001 12.5C9.77907 12.5 9.56711 12.5878 9.41083 12.7440C9.25455 12.9003 9.16675 13.1123 9.16675 13.3333C9.16675 13.5543 9.25455 13.7663 9.41083 13.9225C9.56711 14.0788 9.77907 14.1666 10.0001 14.1666C10.2211 14.1666 10.4331 14.0788 10.5893 13.9225C10.7456 13.7663 10.8334 13.5543 10.8334 13.3333C10.8334 13.1123 10.7456 12.9003 10.5893 12.7440C10.4331 12.5878 10.2211 12.5000 10.0001 12.5Z"
      fill={fill}
    />
  </svg>
);

const TriangleAlertIcon: React.FC<{ className?: string; fill?: string }> = ({ className, fill = '#E84045' }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
    <path
      d="M10.0001 2.10535C9.35241 2.10535 8.70472 2.42118 8.35459 3.05343L1.90440 14.7063C1.22414 15.9354 2.14514 17.5000 3.54990 17.5000H16.4511C17.8559 17.5000 18.7769 15.9354 18.0966 14.7063L11.6456 3.05343C11.2955 2.42118 10.6478 2.10535 10.0001 2.10535ZM10.0001 3.31222C10.2120 3.31222 10.4237 3.42739 10.5519 3.65889L17.0029 15.3117C17.2501 15.7585 16.9605 16.2500 16.4511 16.2500H3.54990C3.04051 16.2500 2.75090 15.7585 2.99815 15.3117L9.44834 3.65889C9.57655 3.42739 9.78821 3.31222 10.0001 3.31222ZM9.99033 6.65776C9.82472 6.66034 9.66690 6.72856 9.55154 6.84743C9.43618 6.96629 9.37272 7.12609 9.37510 7.29171V11.4584C9.37393 11.5412 9.38923 11.6234 9.42011 11.7003C9.45100 11.7771 9.49685 11.8471 9.55500 11.9061C9.61315 11.9650 9.68245 12.0119 9.75886 12.0438C9.83527 12.0758 9.91727 12.0923 10.0001 12.0923C10.0829 12.0923 10.1649 12.0758 10.2413 12.0438C10.3178 12.0119 10.3870 11.9650 10.4452 11.9061C10.5034 11.8471 10.5492 11.7771 10.5801 11.7003C10.6110 11.6234 10.6263 11.5412 10.6251 11.4584V7.29171C10.6263 7.20806 10.6107 7.12501 10.5792 7.04750C10.5477 6.96999 10.5010 6.89959 10.4418 6.84047C10.3826 6.78135 10.3121 6.73472 10.2346 6.70333C10.1570 6.67195 10.0740 6.65645 9.99033 6.65776ZM10.0001 13.3334C9.77909 13.3334 9.56712 13.4212 9.41084 13.5775C9.25456 13.7337 9.16677 13.9457 9.16677 14.1667C9.16677 14.3877 9.25456 14.5997 9.41084 14.7560C9.56712 14.9122 9.77909 15.0000 10.0001 15.0000C10.2211 15.0000 10.4331 14.9122 10.5894 14.7560C10.7456 14.5997 10.8334 14.3877 10.8334 14.1667C10.8334 13.9457 10.7456 13.7337 10.5894 13.5775C10.4331 13.4212 10.2211 13.3334 10.0001 13.3334Z"
      fill={fill}
    />
  </svg>
);

const TrendUpIcon: React.FC<{ baseColor: string; strokeColor: string; className?: string }> = ({
  baseColor,
  strokeColor,
  className,
}) => (
  <svg className={className} width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
    <rect width="28" height="28" rx="14" fill={baseColor} fillOpacity="0.4" />
    <path
      d="M9.50134 12.6111L14.0013 8.16663M14.0013 8.16663L18.5013 12.6111M14.0013 8.16663L14.0013 19.8333"
      stroke={strokeColor}
      strokeWidth="2"
      strokeLinecap="square"
    />
  </svg>
);

const TrendDownIcon: React.FC<{ baseColor: string; strokeColor: string; className?: string }> = ({
  baseColor,
  strokeColor,
  className,
}) => (
  <svg className={className} width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
    <rect width="28" height="28" rx="14" fill={baseColor} fillOpacity="0.4" />
    <path
      d="M18.4987 15.3889L13.9987 19.8334M13.9987 19.8334L9.49866 15.3889M13.9987 19.8334V8.16671"
      stroke={strokeColor}
      strokeWidth="2"
      strokeLinecap="square"
    />
  </svg>
);

/** Deterministic 7-day UTC dates so SSR and client match (no Math.random). */
function weekDates(): Date[] {
  const base = Date.UTC(2026, 3, 23);
  return Array.from({ length: 7 }, (_, i) => new Date(base + i * 86400000));
}

const CHART_COLOR_SCHEME = ['#C4D9FA', '#3B82F6', '#1E3A8A'];

const LEGEND_ITEMS: LegendItem[] = [
  { name: 'Discovery', color: CHART_COLOR_SCHEME[0]! },
  { name: 'Pitch', color: CHART_COLOR_SCHEME[1]! },
  { name: 'Objections', color: CHART_COLOR_SCHEME[2]! },
];

function validateChartData(data: ChartSeries[]): ChartSeries[] {
  return data.map((series) => ({
    ...series,
    data: series.data.map((item) => ({
      ...item,
      data: typeof item.data === 'number' && !Number.isNaN(item.data) ? item.data : 0,
    })),
  }));
}

function buildInitialSeries(dates: Date[]): ChartSeries[] {
  const a = [12, 14, 13, 16, 18, 17, 19];
  const b = [18, 17, 20, 19, 21, 22, 20];
  const c = [8, 9, 7, 10, 11, 9, 10];
  return [
    { key: LEGEND_ITEMS[0]!.name, data: dates.map((key, i) => ({ key, data: a[i] })) },
    { key: LEGEND_ITEMS[1]!.name, data: dates.map((key, i) => ({ key, data: b[i] })) },
    { key: LEGEND_ITEMS[2]!.name, data: dates.map((key, i) => ({ key, data: c[i] })) },
  ];
}

const METRICS_DATA: MetricInfo[] = [
  {
    id: 'mttd',
    Icon: DiamondAlertIcon,
    label: 'Mean time to respond',
    tooltip: 'Mean time to respond',
    value: '6h',
    TrendIcon: TrendUpIcon,
    trendBaseColor: '#E84045',
    trendStrokeColor: '#F08083',
    delay: 0,
    iconFillColor: '#E84045',
  },
  {
    id: 'irt',
    Icon: CircleAlertIcon,
    label: 'First session latency',
    tooltip: 'Time to first recorded session',
    value: '4h',
    TrendIcon: TrendUpIcon,
    trendBaseColor: '#E84045',
    trendStrokeColor: '#F08083',
    delay: 0.05,
    iconFillColor: '#E84045',
  },
  {
    id: 'ier',
    Icon: TriangleAlertIcon,
    label: 'Escalation rate',
    tooltip: 'Share of sessions flagged for manager review',
    value: '10%',
    TrendIcon: TrendDownIcon,
    trendBaseColor: '#40E5D1',
    trendStrokeColor: '#40E5D1',
    delay: 0.1,
    iconFillColor: '#E84045',
  },
];

export type DetailedNormalizedIncidentReportProps = {
  className?: string;
  /** When true, sits inside an existing workspace card (no outer slab / demo shadow). */
  embedded?: boolean;
  /** Show the large title (hidden when the parent already has an “Activity” header). */
  showTitle?: boolean;
  chartHeight?: number;
};

export default function DetailedNormalizedIncidentReport({
  className,
  embedded = false,
  showTitle,
  chartHeight = embedded ? 168 : 200,
}: DetailedNormalizedIncidentReportProps) {
  const dates = useMemo(() => weekDates(), []);
  const validatedChartData = useMemo(() => validateChartData(buildInitialSeries(dates)), [dates]);
  const showHeading = showTitle ?? !embedded;

  return (
    <div
      className={cn(
        'reaviz-activity-scope w-full antialiased',
        embedded
          ? 'text-[color:var(--t1)]'
          : 'min-h-[520px] max-w-md rounded-3xl bg-white pb-4 pl-4 pr-4 pt-4 shadow-[11px_21px_3px_rgba(0,0,0,0.06),14px_27px_7px_rgba(0,0,0,0.10),19px_38px_14px_rgba(0,0,0,0.13)] dark:bg-black',
        className,
      )}
    >
      {showHeading ? (
        <h3
          className={cn(
            'pb-2 pl-2 pr-2 pt-1 text-left text-xl font-bold tracking-tight transition-colors duration-300 sm:text-2xl',
            embedded ? 'text-[color:var(--t1)]' : 'p-7 pb-6 pt-6 text-gray-900 dark:text-white',
          )}
        >
          Incident report
        </h3>
      ) : !embedded ? (
        <p className="px-1 pb-3 pt-1 text-[11px] leading-snug text-[color:var(--t3)]">
          Normalized share of session time by focus area · last 7 days (sample).
        </p>
      ) : null}

      <div className={cn('mb-3 flex flex-wrap justify-between gap-2', embedded ? 'px-1' : 'mb-4 w-full pl-8 pr-8')}>
        {LEGEND_ITEMS.map((item) => (
          <div key={item.name} className="flex items-center gap-2">
            <div className="h-3.5 w-3.5 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden />
            <span
              className={cn(
                'text-[11px] font-medium transition-colors duration-300',
                embedded ? 'text-[color:var(--t2)]' : 'text-xs text-gray-500 dark:text-gray-400',
              )}
            >
              {item.name}
            </span>
          </div>
        ))}
      </div>

      <div className={cn('reaviz-chart-container w-full px-1', embedded ? '' : 'px-2')} style={{ height: chartHeight }}>
        <StackedNormalizedAreaChart
          height={chartHeight}
          id="stacked-normalized-workspace-activity"
          data={validatedChartData as never}
          xAxis={
            <LinearXAxis
              type="time"
              tickSeries={
                <LinearXAxisTickSeries
                  label={
                    <LinearXAxisTickLabel
                      format={(v) =>
                        new Date(v as Date).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' })
                      }
                      fill="var(--reaviz-tick-fill)"
                    />
                  }
                  tickSize={10}
                />
              }
            />
          }
          yAxis={
            <LinearYAxis axisLine={null} tickSeries={<LinearYAxisTickSeries line={null} label={null} tickSize={10} />} />
          }
          series={
            <StackedNormalizedAreaSeries
              line={<Line strokeWidth={2} glow={{ blur: 8 }} />}
              area={
                <Area
                  glow={{ blur: 14 }}
                  gradient={
                    <Gradient
                      stops={[
                        <GradientStop key="a" stopOpacity={0} />,
                        <GradientStop key="b" offset="80%" stopOpacity={0.2} />,
                      ]}
                    />
                  }
                />
              }
              colorScheme={CHART_COLOR_SCHEME}
            />
          }
          gridlines={<GridlineSeries line={<Gridline strokeColor="var(--reaviz-gridline-stroke)" />} />}
        />
      </div>

      <div
        className={cn(
          'flex flex-col divide-y font-[family-name:var(--font-inter)] transition-colors duration-300',
          embedded
            ? 'mt-4 divide-[color:var(--line)] px-1 pb-1'
            : 'mt-2 divide-gray-200 pl-8 pr-8 pt-6 font-mono dark:divide-[#262631]',
        )}
      >
        {METRICS_DATA.map((metric) => (
          <motion.div
            key={metric.id}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: metric.delay, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="flex w-full items-center gap-2 py-3 first:pt-0"
          >
            <div
              className={cn(
                'flex w-1/2 min-w-0 flex-row items-center gap-2 text-[13px] transition-colors duration-300',
                embedded ? 'text-[color:var(--t2)]' : 'text-base text-gray-500 dark:text-gray-400',
              )}
            >
              <metric.Icon fill={metric.iconFillColor} className="shrink-0" />
              <span className="truncate" title={metric.tooltip}>
                {metric.label}
              </span>
            </div>
            <div className="flex w-1/2 min-w-0 items-center justify-end gap-2">
              <span
                className={cn(
                  'shrink-0 text-lg font-semibold tabular-nums transition-colors duration-300 sm:text-xl',
                  embedded ? 'text-[color:var(--t1)]' : 'text-gray-900 dark:text-white',
                )}
              >
                {metric.value}
              </span>
              <metric.TrendIcon baseColor={metric.trendBaseColor} strokeColor={metric.trendStrokeColor} className="shrink-0" />
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
