'use client';

import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import CountUp from 'react-countup';
import {
  BarChart,
  LinearXAxis,
  LinearXAxisTickSeries,
  LinearXAxisTickLabel,
  LinearYAxis,
  LinearYAxisTickSeries,
  BarSeries,
  Bar,
  GridlineSeries,
  Gridline,
} from 'reaviz';
import { cn } from '@/lib/utils';

type GroupedBarChartDataPoint = {
  key: string;
  data: Array<{ key: string; data: number | null | undefined }>;
};

type TimePeriodOption = {
  value: string;
  label: string;
};

const BAR_CHART_COLOR_SCHEME = ['#DAC5F9', '#40E5D1', '#9152EE', '#5B14C5'];

const TIME_PERIOD_OPTIONS: TimePeriodOption[] = [
  { value: 'last-7-days', label: 'Last 7 Days' },
  { value: 'last-30-days', label: 'Last 30 Days' },
  { value: 'last-90-days', label: 'Last 90 Days' },
];

const SOURCE_DATA: GroupedBarChartDataPoint[] = [
  { key: 'Firewall', data: [{ key: 'XML', data: 20 }, { key: 'JSON', data: 30 }, { key: 'HTTPS', data: 45 }, { key: 'SSH', data: 15 }] },
  { key: 'Endpoint', data: [{ key: 'XML', data: 25 }, { key: 'JSON', data: 35 }, { key: 'HTTPS', data: 50 }, { key: 'SSH', data: 10 }] },
  { key: 'Network', data: [{ key: 'XML', data: 15 }, { key: 'JSON', data: 25 }, { key: 'HTTPS', data: 40 }, { key: 'SSH', data: 20 }] },
  { key: 'Cloud', data: [{ key: 'XML', data: 30 }, { key: 'JSON', data: 40 }, { key: 'HTTPS', data: 55 }, { key: 'SSH', data: 25 }] },
];

const LEGEND = [
  { name: 'XML', color: '#DAC5F9' },
  { name: 'JSON', color: '#40E5D1' },
  { name: 'HTTPS', color: '#9152EE' },
  { name: 'SSH', color: '#5B14C5' },
] as const;

function ArrowUpIcon() {
  return <span aria-hidden className="text-xs">↑</span>;
}

function ArrowDownIcon() {
  return <span aria-hidden className="text-xs">↓</span>;
}

export default function MultiSeriesBarBig({ className }: { className?: string }) {
  const [selectedTimePeriod, setSelectedTimePeriod] = useState(TIME_PERIOD_OPTIONS[0].value);

  const validatedChartData = useMemo(
    () =>
      SOURCE_DATA.map((category) => ({
        ...category,
        data: category.data.map((seriesItem) => ({
          ...seriesItem,
          data: typeof seriesItem.data === 'number' && !Number.isNaN(seriesItem.data) ? seriesItem.data : 0,
        })),
      })),
    [],
  );

  return (
    <div
      className={cn(
        'w-full rounded-2xl border border-[#2F3A4D] bg-[#111827] p-5 text-slate-100 shadow-[0_8px_24px_rgba(0,0,0,0.28)]',
        className,
      )}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-xl font-semibold tracking-tight">Incident Report</h3>
        <select
          value={selectedTimePeriod}
          onChange={(e) => setSelectedTimePeriod(e.target.value)}
          className="rounded-lg border border-[#334155] bg-[#0b1220] px-3 py-2 text-xs font-medium text-slate-200 outline-none focus:border-cyan-400"
          aria-label="Select time period"
        >
          {TIME_PERIOD_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2">
        {LEGEND.map((item) => (
          <div key={item.name} className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: item.color }} aria-hidden />
            <span className="text-[11px] text-slate-400">{item.name}</span>
          </div>
        ))}
      </div>

      <div className="mb-6 h-[270px] w-full overflow-x-auto overflow-y-hidden">
        <BarChart
          height={270}
          data={validatedChartData as never}
          yAxis={<LinearYAxis axisLine={null} tickSeries={<LinearYAxisTickSeries line={null} label={null} tickSize={10} />} />}
          xAxis={
            <LinearXAxis
              type="category"
              tickSeries={
                <LinearXAxisTickSeries
                  label={<LinearXAxisTickLabel padding={10} rotation={-35} format={(text) => (typeof text === 'string' ? text : '')} />}
                  tickSize={10}
                />
              }
            />
          }
          series={<BarSeries type="grouped" layout="vertical" colorScheme={BAR_CHART_COLOR_SCHEME} bar={<Bar width={8} gradient={null} />} groupPadding={50} />}
          gridlines={<GridlineSeries line={<Gridline strokeColor="rgba(126,126,143,0.46)" />} />}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-[#31445e] bg-[#0f172a] p-3.5">
          <p className="text-sm text-slate-300">Critical Incidents</p>
          <div className="mt-1.5 flex items-center gap-2">
            <CountUp className="text-2xl font-semibold tabular-nums text-white" start={0} end={321} duration={1.6} />
            <span className="inline-flex items-center gap-1 rounded-md bg-[#2b1518] px-2 py-0.5 text-xs font-semibold text-[#F08083]">
              <ArrowUpIcon />
              12%
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">Compared to 293 last week</p>
        </div>
        <div className="rounded-xl border border-[#31445e] bg-[#0f172a] p-3.5">
          <p className="text-sm text-slate-300">Total Incidents</p>
          <div className="mt-1.5 flex items-center gap-2">
            <CountUp className="text-2xl font-semibold tabular-nums text-white" start={0} end={1120} duration={1.6} />
            <span className="inline-flex items-center gap-1 rounded-md bg-[#103234] px-2 py-0.5 text-xs font-semibold text-[#40E5D1]">
              <ArrowDownIcon />
              4%
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">Compared to 1.06k last week</p>
        </div>
      </div>

      <div className="mt-4 divide-y divide-[#2b3444]">
        {[
          { label: 'Mean Time to Respond', value: '6 Hours', up: true },
          { label: 'Incident Response Time', value: '4 Hours', up: true },
          { label: 'Incident Escalation Rate', value: '10%', up: false },
        ].map((metric, idx) => (
          <motion.div
            key={metric.label}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.04 }}
            className="flex items-center justify-between py-3"
          >
            <p className="text-sm text-slate-300">{metric.label}</p>
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold text-white">{metric.value}</span>
              <span
                className={cn(
                  'inline-flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold',
                  metric.up ? 'bg-[#2b1518] text-[#F08083]' : 'bg-[#103234] text-[#40E5D1]',
                )}
              >
                {metric.up ? '↑' : '↓'}
              </span>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
