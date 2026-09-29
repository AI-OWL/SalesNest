'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart,
  BarSeries,
  Bar,
  LinearYAxis,
  LinearYAxisTickSeries,
  LinearXAxis,
  LinearXAxisTickSeries,
  LinearXAxisTickLabel,
} from 'reaviz';
import { cn } from '@/lib/utils';

const DEFAULT_CATEGORY_DATA = [
  { key: 'Service A', data: 10 },
  { key: 'Service B', data: 15 },
  { key: 'Service C', data: 7 },
  { key: 'Service D', data: 20 },
  { key: 'Service E', data: 12 },
  { key: 'Service F', data: 18 },
  { key: 'Service G', data: 9 },
];

const BAR_COLORS = ['#5B14C5', '#9152EE', '#40E5D1', '#A840E8', '#4C86FF', '#0D4ED2', '#40D3F4'];

const DiamondAlertIcon = ({ className, fill = '#E84045' }: { className?: string; fill?: string }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
    <path
      d="M9.92844 1.25411C9.32947 1.25895 8.73263 1.49041 8.28293 1.94747L1.92062 8.41475C1.02123 9.32885 1.03336 10.8178 1.94748 11.7172L8.41476 18.0795C9.32886 18.9789 10.8178 18.9667 11.7172 18.0526L18.0795 11.5861C18.979 10.6708 18.9667 9.18232 18.0526 8.28291L11.5853 1.92061C11.1283 1.47091 10.5274 1.24926 9.92844 1.25411ZM9.93901 2.49597C10.2155 2.49373 10.4926 2.59892 10.7089 2.81172L17.1762 9.17403C17.6087 9.59962 17.6139 10.2767 17.1884 10.7097L10.8261 17.1761C10.4005 17.6087 9.72379 17.614 9.29123 17.1884L2.82394 10.826C2.39139 10.4005 2.38613 9.72378 2.81174 9.29121L9.17404 2.82393C9.38684 2.60765 9.66256 2.4982 9.93901 2.49597ZM9.99028 5.40775C9.82481 5.41034 9.66711 5.47845 9.55178 5.59714C9.43645 5.71583 9.37289 5.87541 9.37505 6.04089V11.0409C9.37388 11.1237 9.38918 11.2059 9.42006 11.2828C9.45095 11.3596 9.4968 11.4296 9.55495 11.4886C9.6131 11.5476 9.6824 11.5944 9.75881 11.6264C9.83522 11.6583 9.91722 11.6748 10 11.6748C10.0829 11.6748 10.1649 11.6583 10.2413 11.6264C10.3177 11.5944 10.387 11.5476 10.4451 11.4886C10.5033 11.4296 10.5492 11.3596 10.58 11.2828C10.6109 11.2059 10.6262 11.1237 10.625 11.0409V6.04089C10.6261 5.95731 10.6105 5.87435 10.5789 5.79694C10.5474 5.71952 10.5006 5.64922 10.4415 5.59019C10.3823 5.53115 10.3119 5.48459 10.2344 5.45326C10.1569 5.42192 10.0739 5.40645 9.99028 5.40775ZM10 12.9159C9.77904 12.9159 9.56707 13.0037 9.41079 13.16C9.25451 13.3162 9.16672 13.5282 9.16672 13.7492C9.16672 13.9702 9.25451 14.1822 9.41079 14.3385C9.56707 14.4948 9.77904 14.5826 10 14.5826C10.2211 14.5826 10.433 14.4948 10.5893 14.3385C10.7456 14.1822 10.8334 13.9702 10.8334 13.7492C10.8334 13.5282 10.7456 13.3162 10.5893 13.16C10.433 13.0037 10.2211 12.9159 10 12.9159Z"
      fill={fill}
    />
  </svg>
);

const CircleAlertIcon = ({ className, fill = '#E84045' }: { className?: string; fill?: string }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
    <path
      d="M10.0001 1.66663C5.40511 1.66663 1.66675 5.40499 1.66675 9.99996C1.66675 14.5949 5.40511 18.3333 10.0001 18.3333C14.5951 18.3333 18.3334 14.5949 18.3334 9.99996C18.3334 5.40499 14.5951 1.66663 10.0001 1.66663ZM10.0001 2.91663C13.9195 2.91663 17.0834 6.08054 17.0834 9.99996C17.0834 13.9194 13.9195 17.0833 10.0001 17.0833C6.08066 17.0833 2.91675 13.9194 2.91675 9.99996C2.91675 6.08054 6.08066 2.91663 10.0001 2.91663ZM9.99032 5.82434C9.8247 5.82693 9.66688 5.89515 9.55152 6.01401C9.43616 6.13288 9.37271 6.29267 9.37508 6.45829V10.625C9.37391 10.7078 9.38921 10.79 9.42009 10.8669C9.45098 10.9437 9.49683 11.0137 9.55498 11.0726C9.61313 11.1316 9.68243 11.1785 9.75884 11.2104C9.83525 11.2424 9.91725 11.2589 10.0001 11.2589C10.0829 11.2589 10.1649 11.2424 10.2413 11.2104C10.3177 11.1785 10.387 11.1316 10.4452 11.0726C10.5033 11.0137 10.5492 10.9437 10.5801 10.8669C10.611 10.79 10.6263 10.7078 10.6251 10.625V6.45829C10.6263 6.37464 10.6107 6.2916 10.5792 6.21409C10.5477 6.13658 10.501 6.06618 10.4418 6.00706C10.3826 5.94794 10.3121 5.9013 10.2346 5.86992C10.157 5.83853 10.074 5.82303 9.99032 5.82434ZM10.0001 12.5C9.77907 12.5 9.56711 12.5878 9.41083 12.744C9.25455 12.9003 9.16675 13.1123 9.16675 13.3333C9.16675 13.5543 9.25455 13.7663 9.41083 13.9225C9.56711 14.0788 9.77907 14.1666 10.0001 14.1666C10.2211 14.1666 10.4331 14.0788 10.5893 13.9225C10.7456 13.7663 10.8334 13.5543 10.8334 13.3333C10.8334 13.1123 10.7456 12.9003 10.5893 12.744C10.4331 12.5878 10.2211 12.5 10.0001 12.5Z"
      fill={fill}
    />
  </svg>
);

const TriangleAlertIcon = ({ className, fill = '#E84045' }: { className?: string; fill?: string }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
    <path
      d="M10.0001 2.10535C9.35241 2.10535 8.70472 2.42118 8.35459 3.05343L1.90440 14.7063C1.22414 15.9354 2.14514 17.5000 3.54990 17.5000H16.4511C17.8559 17.5000 18.7769 15.9354 18.0966 14.7063L11.6456 3.05343C11.2955 2.42118 10.6478 2.10535 10.0001 2.10535ZM10.0001 3.31222C10.2120 3.31222 10.4237 3.42739 10.5519 3.65889L17.0029 15.3117C17.2501 15.7585 16.9605 16.2500 16.4511 16.2500H3.54990C3.04051 16.2500 2.75090 15.7585 2.99815 15.3117L9.44834 3.65889C9.57655 3.42739 9.78821 3.31222 10.0001 3.31222ZM9.99033 6.65776C9.82472 6.66034 9.66690 6.72856 9.55154 6.84743C9.43618 6.96629 9.37272 7.12609 9.37510 7.29171V11.4584C9.37393 11.5412 9.38923 11.6234 9.42011 11.7003C9.45100 11.7771 9.49685 11.8471 9.55500 11.9061C9.61315 11.9650 9.68245 12.0119 9.75886 12.0438C9.83527 12.0758 9.91727 12.0923 10.0001 12.0923C10.0829 12.0923 10.1649 12.0758 10.2413 12.0438C10.3178 12.0119 10.3870 11.9650 10.4452 11.9061C10.5034 11.8471 10.5492 11.7771 10.5801 11.7003C10.6110 11.6234 10.6263 11.5412 10.6251 11.4584V7.29171C10.6263 7.20806 10.6107 7.12501 10.5792 7.04750C10.5477 6.96999 10.5010 6.89959 10.4418 6.84047C10.3826 6.78135 10.3121 6.73472 10.2346 6.70333C10.1570 6.67195 10.0740 6.65645 9.99033 6.65776ZM10.0001 13.3334C9.77909 13.3334 9.56712 13.4212 9.41084 13.5775C9.25456 13.7337 9.16677 13.9457 9.16677 14.1667C9.16677 14.3877 9.25456 14.5997 9.41084 14.7560C9.56712 14.9122 9.77909 15.0000 10.0001 15.0000C10.2211 15.0000 10.4331 14.9122 10.5894 14.7560C10.7456 14.5997 10.8334 14.3877 10.8334 14.1667C10.8334 13.9457 10.7456 13.7337 10.5894 13.5775C10.4331 13.4212 10.2211 13.3334 10.0001 13.3334Z"
      fill={fill}
    />
  </svg>
);

function TrendUpBadge({ base, stroke }: { base: string; stroke: string }) {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <rect width="28" height="28" rx="14" fill={base} fillOpacity="0.4" />
      <path
        d="M9.50134 12.6111L14.0013 8.16663M14.0013 8.16663L18.5013 12.6111M14.0013 8.16663L14.0013 19.8333"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="square"
      />
    </svg>
  );
}

function TrendDownBadge({ base, stroke }: { base: string; stroke: string }) {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <rect width="28" height="28" rx="14" fill={base} fillOpacity="0.4" />
      <path
        d="M18.4987 15.3889L13.9987 19.8334M13.9987 19.8334L9.49866 15.3889M13.9987 19.8334V8.16671"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="square"
      />
    </svg>
  );
}

export type IncidentBarChartProps = {
  className?: string;
  /** Category bars `{ key, data }[]`. */
  data?: { key: string; data: number }[];
  /** Chart height in px when not using `fillVertical`. */
  chartHeight?: number;
  /** Standalone demo card (fixed max width + heavy shadow). */
  variant?: 'embedded' | 'card';
  /**
   * Grow chart to fill remaining column space (parent should be a flex column with `flex-1`).
   * Used beside Company Information so Pulse + incident match row height without inner scroll.
   */
  fillVertical?: boolean;
  /** When false, title/subtitle above the chart are omitted (parent supplies the card header). */
  showChrome?: boolean;
};

export default function IncidentBarChart({
  className,
  data = DEFAULT_CATEGORY_DATA,
  chartHeight: chartHeightProp,
  variant = 'embedded',
  fillVertical = false,
  showChrome = true,
}: IncidentBarChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState(320);
  const chartHeight = chartHeightProp ?? (variant === 'card' ? 200 : 132);

  useLayoutEffect(() => {
    if (fillVertical) return;
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setChartWidth(Math.max(160, Math.floor(el.clientWidth)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fillVertical]);

  if (variant === 'card') {
    return (
      <div
        className={cn(
          'flex w-full max-w-[375px] flex-col overflow-hidden rounded-3xl bg-black pb-4 pl-0 pr-0 pt-4 shadow-[11px_21px_3px_rgba(0,0,0,0.06),14px_27px_7px_rgba(0,0,0,0.10),19px_38px_14px_rgba(0,0,0,0.13),27px_54px_27px_rgba(0,0,0,0.16)]',
          className,
        )}
      >
        <IncidentBarChartInner
          fillVertical={false}
          showChrome
          chartWidth={375}
          chartHeight={chartHeight}
          data={data}
          titleClass="px-7 pb-6 pt-6 text-3xl font-bold text-white"
          useWorkspaceTokens={false}
        />
      </div>
    );
  }

  if (fillVertical) {
    return (
      <div className={cn('reaviz-activity-scope flex min-h-0 w-full flex-1 flex-col overflow-hidden', className)}>
        <IncidentBarChartInner
          fillVertical
          showChrome={showChrome}
          chartWidth={320}
          chartHeight={120}
          data={data}
          titleClass="shrink-0 px-3 pb-1 pt-2 text-left text-sn-base font-semibold tracking-tight text-[color:var(--t1)]"
          useWorkspaceTokens
        />
      </div>
    );
  }

  return (
    <div ref={wrapRef} className={cn('reaviz-activity-scope w-full', className)}>
      <IncidentBarChartInner
        fillVertical={false}
        showChrome={showChrome}
        chartWidth={chartWidth}
        chartHeight={chartHeight}
        data={data}
        titleClass="px-3 pb-2 pt-1 text-left text-sn-base font-semibold tracking-tight text-[color:var(--t1)]"
        useWorkspaceTokens
      />
    </div>
  );
}

function IncidentBarChartInner({
  fillVertical,
  showChrome,
  chartWidth,
  chartHeight,
  data: chartData,
  titleClass,
  useWorkspaceTokens,
}: {
  fillVertical: boolean;
  showChrome: boolean;
  chartWidth: number;
  chartHeight: number;
  data: { key: string; data: number }[];
  titleClass: string;
  useWorkspaceTokens: boolean;
}) {
  const chartSlotRef = useRef<HTMLDivElement>(null);
  const [flexDims, setFlexDims] = useState({ w: 320, h: 100 });

  useLayoutEffect(() => {
    if (!fillVertical) return;
    const el = chartSlotRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setFlexDims({
        w: Math.max(140, Math.floor(r.width)),
        h: Math.max(72, Math.floor(r.height)),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fillVertical]);

  const w = fillVertical ? flexDims.w : chartWidth;
  const h = fillVertical ? flexDims.h : chartHeight;
  const sub = useWorkspaceTokens ? 'text-[color:var(--t3)]' : 'text-zinc-500';
  const rowLabel = useWorkspaceTokens ? 'text-[color:var(--t3)]' : 'text-[#9A9AAF]';
  const value = useWorkspaceTokens ? 'text-[color:var(--t1)]' : 'text-white';
  const chartBlock = (
    <div
      ref={fillVertical ? chartSlotRef : undefined}
      className={cn(
        'w-full overflow-x-auto overflow-y-hidden',
        fillVertical ? 'min-h-0 flex-1' : '',
        fillVertical && !showChrome && 'pt-2',
      )}
      style={fillVertical ? undefined : { minHeight: chartHeight }}
    >
      <BarChart
        id="incident-bar-pulse"
        width={w}
        height={h}
        data={chartData as never}
        yAxis={<LinearYAxis axisLine={null} tickSeries={<LinearYAxisTickSeries line={null} label={null} />} />}
        xAxis={
          <LinearXAxis
            type="category"
            tickSeries={
              <LinearXAxisTickSeries
                label={
                  <LinearXAxisTickLabel
                    padding={8}
                    rotation={-40}
                    fill="var(--reaviz-tick-fill)"
                    format={(text) => {
                      const s = typeof text === 'string' ? text : String(text);
                      return s.length > 5 ? `${s.slice(0, 5)}…` : s;
                    }}
                  />
                }
                tickSize={fillVertical ? 22 : 28}
              />
            }
          />
        }
        series={
          <BarSeries
            bar={<Bar glow={{ blur: 16, opacity: 0.35 }} gradient={null} />}
            colorScheme={BAR_COLORS}
            padding={0.22}
          />
        }
      />
    </div>
  );

  const rowPad = fillVertical ? 'py-2' : 'py-3';

  const metricsBlock = (
    <div className={cn('flex shrink-0 flex-col gap-1 px-3 pb-2 pt-1 font-mono', rowLabel)}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className={cn('flex w-full items-center gap-2', rowPad)}
      >
          <div className={cn('flex w-1/2 min-w-0 flex-row items-center gap-2 text-sn-xs', rowLabel)}>
            <DiamondAlertIcon />
            <span className="truncate" title="Mean Time to Respond">
              Mean time to respond
            </span>
          </div>
          <div className="flex w-1/2 justify-end gap-2">
            <span className={cn('text-sn-base font-semibold tabular-nums', value)}>6 Hours</span>
            <TrendUpBadge base="#E84045" stroke="#F08083" />
          </div>
      </motion.div>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className={cn('flex w-full items-center gap-2', rowPad)}
      >
          <div className={cn('flex w-1/2 min-w-0 flex-row items-center gap-2 text-sn-xs', rowLabel)}>
            <CircleAlertIcon />
            <span className="truncate" title="Incident Response Time">
              Incident response time
            </span>
          </div>
          <div className="flex w-1/2 justify-end gap-2">
            <span className={cn('text-sn-base font-semibold tabular-nums', value)}>4 Hours</span>
            <TrendUpBadge base="#E84045" stroke="#F08083" />
          </div>
      </motion.div>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className={cn('flex w-full items-center gap-2', rowPad)}
      >
          <div className={cn('flex w-1/2 min-w-0 flex-row items-center gap-2 text-sn-xs', rowLabel)}>
            <TriangleAlertIcon />
            <span className="truncate" title="Incident Escalation Rate">
              Incident escalation rate
            </span>
          </div>
          <div className="flex w-1/2 justify-end gap-2">
            <span className={cn('text-sn-base font-semibold tabular-nums', value)}>10%</span>
            <TrendDownBadge base="#40E5D1" stroke="#40E5D1" />
          </div>
      </motion.div>
    </div>
  );

  if (fillVertical) {
    return (
      <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
        {showChrome ? (
          <>
            <h3 className={titleClass}>Incident report</h3>
            <p className={cn('mb-1 shrink-0 px-3 text-sn-xs leading-snug', sub)}>Sample category mix · operational view</p>
          </>
        ) : null}
        {chartBlock}
        {metricsBlock}
      </div>
    );
  }

  return (
    <>
      {showChrome ? (
        <>
          <h3 className={titleClass}>Incident report</h3>
          <p className={cn('mb-2 px-3 text-sn-xs leading-snug', sub)}>Sample category mix · operational view</p>
        </>
      ) : null}
      {chartBlock}
      {metricsBlock}
    </>
  );
}
