'use client';

import type { ReactElement } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Funnel,
  FunnelChart,
  LabelList,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SERIES_COLORS, TONE_COLOR } from '@/features/platform-ops/command-center/layout';
import { WidgetEmpty } from '@/features/platform-ops/command-center/WidgetCard';
import { useCommandCenterStore } from '@/features/platform-ops/command-center/store';
import type {
  ComboSeries,
  DonutChart as DonutData,
  FunnelChart as FunnelData,
  GroupedBars,
  Heatmap,
  RankedBars,
  ScatterChart as ScatterData,
  StackedSeries,
} from '@/features/platform-ops/command-center/types';

type TooltipRow = {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
};

/** Compact, white tooltip — no bulky grey Recharts default box. */
export function CcTooltip({
  active,
  payload,
  label,
  money,
}: {
  active?: boolean;
  payload?: TooltipRow[];
  label?: string | number;
  money?: boolean;
}) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((r) => r.value != null && r.value !== '');
  if (!rows.length) return null;

  const format = (v: number | string | undefined) => {
    if (v == null) return '—';
    if (!money || typeof v !== 'number') return String(v);
    if (Math.abs(v) >= 1000) return `$${v.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
    return `$${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <div
      className="pointer-events-none rounded-md border border-[color:var(--line)] bg-white px-2.5 py-1.5 shadow-[0_6px_18px_rgba(15,23,42,0.12)] dark:bg-[color:var(--s1)]"
      style={{ outline: 'none' }}
    >
      {label != null && label !== '' ? (
        <p className="mb-0.5 text-sn-xs font-medium uppercase tracking-wide text-[color:var(--t2)]">
          {String(label)}
        </p>
      ) : null}
      {rows.map((row, i) => (
        <p
          key={`${row.name ?? row.dataKey ?? i}`}
          className="flex items-center gap-1.5 text-sn-xs leading-tight text-[color:var(--t2)]"
        >
          <span
            className="size-1.5 shrink-0 rounded-full"
            style={{ background: row.color || 'var(--blue)' }}
            aria-hidden
          />
          <span className="truncate">{row.name}</span>
          <span className="ml-auto font-semibold tabular-nums text-[color:var(--t1)]">
            {format(row.value)}
          </span>
        </p>
      ))}
    </div>
  );
}

const CC_TOOLTIP = {
  content: <CcTooltip />,
  cursor: { fill: 'color-mix(in oklab, var(--blue) 5%, transparent)', stroke: 'none' } as const,
  wrapperStyle: { outline: 'none', zIndex: 20 } as const,
  allowEscapeViewBox: { x: true, y: true } as const,
};

const CC_TOOLTIP_MONEY = {
  ...CC_TOOLTIP,
  content: <CcTooltip money />,
};

function chartHeight() {
  return useCommandCenterStore.getState().density === 'compact' ? 160 : 220;
}

export function ChartBox({ children, empty }: { children: ReactElement; empty?: string | null }) {
  const density = useCommandCenterStore((s) => s.density);
  const h = density === 'compact' ? 160 : 220;
  if (empty) return <WidgetEmpty message={empty} />;
  return (
    <div className="w-full" style={{ height: h }}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

const GRID = { stroke: 'color-mix(in oklab, var(--line) 80%, transparent)', strokeDasharray: '3 3' };
const TICK = { fill: 'var(--t2)', fontSize: 11 };

export function StackedAreaBlock({ data }: { data: StackedSeries }) {
  if (!data.points.length) return <WidgetEmpty message="No series for this range." />;
  const keys = data.keys.filter((k) => k !== 'Target' && k !== 'Budget');
  const overlay = data.keys.find((k) => k === 'Target' || k === 'Budget');
  return (
    <ChartBox>
      <AreaChart data={data.points.map((p) => ({ label: p.label, ...p.values }))}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="label" tick={TICK} interval="preserveStartEnd" />
        <YAxis tick={TICK} width={42} />
        <Tooltip {...CC_TOOLTIP_MONEY} />
        {keys.map((key, i) => (
          <Area
            key={key}
            type="monotone"
            dataKey={key}
            stackId="s"
            isAnimationActive={false}
            stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
            fill={SERIES_COLORS[i % SERIES_COLORS.length]}
            fillOpacity={0.28}
            strokeWidth={1.5}
          />
        ))}
        {overlay ? (
          <Line
            type="monotone"
            dataKey={overlay}
            stroke="var(--t2)"
            strokeDasharray="4 4"
            dot={false}
            strokeWidth={1.5}
          />
        ) : null}
      </AreaChart>
    </ChartBox>
  );
}

export function StackedBarBlock({ data }: { data: StackedSeries }) {
  if (!data.points.length) return <WidgetEmpty message="No cost composition yet." />;
  return (
    <ChartBox>
      <BarChart data={data.points.map((p) => ({ label: p.label, ...p.values }))}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="label" tick={TICK} />
        <YAxis tick={TICK} width={42} />
        <Tooltip {...CC_TOOLTIP_MONEY} />
        {data.keys.map((key, i) => (
          <Bar
            key={key}
            dataKey={key}
            stackId="opex"
            isAnimationActive={false}
            fill={SERIES_COLORS[i % SERIES_COLORS.length]}
            radius={i === data.keys.length - 1 ? [4, 4, 0, 0] : 0}
          />
        ))}
      </BarChart>
    </ChartBox>
  );
}

export function ComboBlock({ data, yRight }: { data: ComboSeries; yRight?: string }) {
  if (!data.points.length) return <WidgetEmpty message="No trend yet." />;
  const rows = data.points.map((p) => ({ label: p.label, ...p.values }));
  return (
    <ChartBox>
      <ComposedChart data={rows}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="label" tick={TICK} />
        <YAxis yAxisId="left" tick={TICK} width={42} />
        {yRight ? <YAxis yAxisId="right" orientation="right" tick={TICK} width={36} /> : null}
        <Tooltip {...CC_TOOLTIP} />
        {data.bar_keys.map((key, i) => (
          <Bar
            key={key}
            yAxisId="left"
            dataKey={key}
            fill={SERIES_COLORS[i % SERIES_COLORS.length]}
            radius={[4, 4, 0, 0]}
          />
        ))}
        {data.line_keys.map((key, i) => (
          <Line
            key={key}
            yAxisId={yRight === key ? 'right' : 'left'}
            type="monotone"
            dataKey={key}
            stroke={key === 'benchmark' || key === 'target' ? 'var(--t2)' : SERIES_COLORS[(i + 2) % SERIES_COLORS.length]}
            strokeDasharray={key === 'benchmark' || key === 'target' ? '4 4' : undefined}
            dot={false}
            strokeWidth={2}
          />
        ))}
      </ComposedChart>
    </ChartBox>
  );
}

export function DonutBlock({ data }: { data: DonutData }) {
  if (!data.slices.length) return <WidgetEmpty message="No concentration data." />;
  return (
    <ChartBox>
      <PieChart>
        <Pie
          data={data.slices}
          dataKey="value"
          nameKey="name"
          innerRadius="58%"
          outerRadius="80%"
          paddingAngle={2}
        >
          {data.slices.map((slice, i) => (
            <Cell
              key={slice.name}
              fill={TONE_COLOR[slice.tone || ''] || SERIES_COLORS[i % SERIES_COLORS.length]}
            />
          ))}
        </Pie>
        <Tooltip {...CC_TOOLTIP_MONEY} />
        <Legend wrapperStyle={{ fontSize: 11, color: 'var(--t2)' }} />
      </PieChart>
    </ChartBox>
  );
}

export function FunnelBlock({ data }: { data: FunnelData }) {
  if (!data.stages.length) return <WidgetEmpty message="No funnel stages yet." />;
  const rows = data.stages.map((s) => ({ name: s.stage, value: s.count }));
  return (
    <ChartBox>
      <FunnelChart>
        <Tooltip {...CC_TOOLTIP} />
        <Funnel data={rows} dataKey="value" nameKey="name" isAnimationActive={false}>
          {rows.map((_, i) => (
            <Cell key={i} fill={SERIES_COLORS[i % SERIES_COLORS.length]} />
          ))}
          <LabelList position="right" fill="var(--t1)" stroke="none" dataKey="name" fontSize={11} />
        </Funnel>
      </FunnelChart>
    </ChartBox>
  );
}

export function HorizontalBars({ data, money }: { data: RankedBars; money?: boolean }) {
  if (!data.bars.length) return <WidgetEmpty message="Nothing to rank for this range." />;
  const rows = data.bars.map((b) => ({
    name: b.name.length > 22 ? `${b.name.slice(0, 20)}…` : b.name,
    value: b.value,
    fill: TONE_COLOR[b.tone] || 'var(--blue)',
  }));
  return (
    <ChartBox>
      <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 12 }}>
        <CartesianGrid {...GRID} horizontal={false} />
        <XAxis type="number" tick={TICK} tickFormatter={money ? (v) => `$${v}` : undefined} />
        <YAxis type="category" dataKey="name" tick={TICK} width={110} />
        <Tooltip {...(money ? CC_TOOLTIP_MONEY : CC_TOOLTIP)} />
        <Bar dataKey="value" radius={[0, 4, 4, 0]} isAnimationActive={false}>
          {rows.map((row) => (
            <Cell key={row.name} fill={row.fill} />
          ))}
        </Bar>
      </BarChart>
    </ChartBox>
  );
}

export function ScatterBlock({ data }: { data: ScatterData }) {
  if (!data.points.length) return <WidgetEmpty message="No client profitability points yet." />;
  const rows = data.points.map((p) => ({
    name: p.name,
    x: p.x,
    y: p.y,
    fill: TONE_COLOR[p.tone] || 'var(--blue)',
  }));
  return (
    <ChartBox>
      <ScatterChart margin={{ left: 8, right: 8 }}>
        <CartesianGrid {...GRID} />
        <XAxis type="number" dataKey="x" name={data.x_label} tick={TICK} />
        <YAxis type="number" dataKey="y" name={data.y_label} tick={TICK} width={42} />
        <Tooltip {...CC_TOOLTIP} cursor={{ strokeDasharray: '3 3' }} />
        <Scatter data={rows} isAnimationActive={false}>
          {rows.map((row) => (
            <Cell key={row.name} fill={row.fill} />
          ))}
        </Scatter>
      </ScatterChart>
    </ChartBox>
  );
}

export function GroupedBarBlock({ data }: { data: GroupedBars }) {
  if (!data.points.length) return <WidgetEmpty message="No model costs yet." />;
  return (
    <ChartBox>
      <BarChart data={data.points.map((p) => ({ label: p.label, ...p.values }))}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="label" tick={TICK} interval={0} angle={-20} height={48} textAnchor="end" />
        <YAxis tick={TICK} width={42} />
        <Tooltip {...CC_TOOLTIP_MONEY} />
        {data.keys.map((key, i) => (
          <Bar
            key={key}
            dataKey={key}
            fill={SERIES_COLORS[i % SERIES_COLORS.length]}
            radius={[3, 3, 0, 0]}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </ChartBox>
  );
}

export function HeatmapGrid({ data }: { data: Heatmap }) {
  if (!data.rows.length || !data.cols.length) {
    return <WidgetEmpty message="No failures in this window." />;
  }
  const max = Math.max(1, ...data.cells.map((c) => c.value));
  const lookup = new Map(data.cells.map((c) => [`${c.row}:${c.col}`, c.value]));
  return (
    <div className="overflow-x-auto">
      <table className="sn-table-05 w-full border-collapse text-sn-xs">
        <thead>
          <tr>
            <th className="p-1 text-left font-medium text-[color:var(--t2)]">Model</th>
            {data.cols.map((col) => (
              <th key={col} className="p-1 font-medium text-[color:var(--t2)]">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={row}>
              <td className="whitespace-nowrap p-1 text-[color:var(--t1)]">{row}</td>
              {data.cols.map((col) => {
                const v = lookup.get(`${row}:${col}`) ?? 0;
                const t = v / max;
                return (
                  <td key={col} className="p-0.5">
                    <div
                      title={`${row} ${col}: ${v}`}
                      className="h-7 rounded-sm"
                      style={{
                        background: `color-mix(in oklab, var(--r) ${Math.round(t * 70)}%, var(--s3))`,
                      }}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SparkArea({ values }: { values: { label: string; value: number }[] }) {
  if (!values.length) return null;
  return (
    <div className="h-10 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={values}>
          <Area
            type="monotone"
            dataKey="value"
            stroke="var(--blue)"
            fill="color-mix(in oklab, var(--blue) 28%, transparent)"
            strokeWidth={1.5}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

void chartHeight;
