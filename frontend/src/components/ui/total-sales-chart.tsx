'use client';

import * as React from 'react';
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { Check, ChevronsUpDown, Search, TrendingDown, TrendingUp, X } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const READINESS_CHART_CARD = cn(
  'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_1px_2px_rgba(15,23,42,0.06),0_0_0_1px_rgba(15,23,42,0.04)]',
  'dark:border-[color:rgba(255,255,255,0.12)] dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.28)]',
);

const FORECAST_DAYS = 4;

function withForecastRows(
  rows: HeroChartRow[],
  seriesKeys: string[],
): { data: HeroChartRow[]; forecastFromIndex: number } {
  if (!rows.length || !seriesKeys.length) {
    return { data: rows, forecastFromIndex: rows.length };
  }

  const last = rows[rows.length - 1]!;
  const prev = rows.length > 1 ? rows[rows.length - 2]! : last;
  const lastDate = new Date(`${last.time}T12:00:00`);
  if (Number.isNaN(lastDate.getTime())) {
    return { data: rows, forecastFromIndex: rows.length };
  }

  const forecast: HeroChartRow[] = [];
  for (let i = 1; i <= FORECAST_DAYS; i += 1) {
    const d = new Date(lastDate);
    d.setDate(lastDate.getDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const row: HeroChartRow = {
      time: iso,
      dateLabel: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      __forecast: 1,
    };
    for (const key of seriesKeys) {
      const a = typeof last[key] === 'number' ? (last[key] as number) : 0;
      const b = typeof prev[key] === 'number' ? (prev[key] as number) : a;
      const slope = a - b;
      row[key] = Math.max(0, Math.round((a + slope * i) * 10) / 10);
      row[`${key}__hist`] = i === 1 ? a : null;
      row[`${key}__fc`] = row[key];
    }
    forecast.push(row);
  }

  // Split history vs forecast keys for dashed future segments.
  const hist = rows.map((r) => {
    const copy: HeroChartRow = { ...r, __forecast: 0 };
    for (const key of seriesKeys) {
      copy[`${key}__hist`] = r[key] ?? 0;
      copy[`${key}__fc`] = null;
    }
    return copy;
  });
  // Bridge: last historical point also seeds forecast series so the dashed line connects.
  const bridge = hist[hist.length - 1]!;
  for (const key of seriesKeys) {
    bridge[`${key}__fc`] = bridge[key] ?? 0;
  }

  return { data: [...hist, ...forecast], forecastFromIndex: hist.length - 1 };
}

export type HeroPeriod = '30d' | '90d' | 'ytd';

export type HeroMetricRow = {
  key: string;
  name: string;
  amountLabel: string;
  change: string;
  isPositive: boolean;
  color: string;
  unit: string;
  initials?: string;
};

export type HeroChartRow = {
  time: string;
  dateLabel: string;
  [metricKey: string]: string | number | null | undefined;
};

export type PeopleOption = {
  user_id: string;
  full_name: string;
  email?: string | null;
  initials: string;
  status?: string | null;
};

const PERIODS: { label: string; value: HeroPeriod }[] = [
  { label: '30D', value: '30d' },
  { label: '90D', value: '90d' },
  { label: 'YTD', value: 'ytd' },
];

const LINE_COLORS = [
  '#f97316',
  '#0ea5e9',
  '#22c55e',
  '#a855f7',
  '#eab308',
  '#ec4899',
  '#14b8a6',
  '#6366f1',
];

export function metricLineColor(index: number): string {
  return LINE_COLORS[index % LINE_COLORS.length]!;
}

function formatHeadlineValue(value: number | null | undefined, unit: string): string {
  if (value == null || Number.isNaN(value)) return '—';
  if (unit === 'percent') return `${Math.round(value * 10) / 10}%`;
  if (unit === 'count') return `${Math.round(value)}`;
  return `${Math.round(value * 10) / 10}`;
}

function PeopleMultiSelect({
  options,
  selectedIds,
  onChange,
  maxSelect = 8,
  disabled,
}: {
  options: PeopleOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  maxSelect?: number;
  disabled?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');

  const selected = React.useMemo(
    () => options.filter((o) => selectedIds.includes(o.user_id)),
    [options, selectedIds],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.full_name.toLowerCase().includes(q) ||
        (o.email || '').toLowerCase().includes(q),
    );
  }, [options, query]);

  const label =
    selected.length === 0
      ? 'Select people'
      : selected.length === 1
        ? selected[0]!.full_name
        : `${selected.length} people`;

  const toggle = (id: string) => {
    if (selectedIds.includes(id)) {
      if (selectedIds.length <= 1) return;
      onChange(selectedIds.filter((x) => x !== id));
      return;
    }
    if (selectedIds.length >= maxSelect) return;
    onChange([...selectedIds, id]);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          className="h-8 min-w-[10.5rem] max-w-[16rem] justify-between gap-2 px-2.5 font-medium text-muted-foreground"
        >
          <span className="truncate">{label}</span>
          <ChevronsUpDown className="size-3.5 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(20rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center gap-2 border-b px-2.5 py-2">
          <Search className="size-3.5 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reps…"
            className="h-7 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div className="max-h-64 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">No reps found</p>
          ) : (
            filtered.map((person) => {
              const checked = selectedIds.includes(person.user_id);
              const atCap = !checked && selectedIds.length >= maxSelect;
              const colorIdx = checked
                ? selectedIds.indexOf(person.user_id)
                : options.findIndex((o) => o.user_id === person.user_id);
              return (
                <button
                  key={person.user_id}
                  type="button"
                  disabled={atCap}
                  onClick={() => toggle(person.user_id)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted/70',
                    checked && 'bg-muted/50',
                    atCap && 'opacity-40',
                  )}
                >
                  <Checkbox checked={checked} className="pointer-events-none" tabIndex={-1} />
                  <span
                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                    style={{ backgroundColor: metricLineColor(Math.max(0, colorIdx)) }}
                  >
                    {person.initials}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {person.full_name}
                    </span>
                    {person.email ? (
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {person.email}
                      </span>
                    ) : null}
                  </span>
                  {checked ? <Check className="size-3.5 shrink-0 text-foreground/70" /> : null}
                </button>
              );
            })
          )}
        </div>
        <div className="flex items-center justify-between border-t px-2.5 py-1.5 text-[11px] text-muted-foreground">
          <span>
            {selectedIds.length}/{maxSelect} selected
          </span>
          {selectedIds.length > 1 ? (
            <button
              type="button"
              className="font-medium text-foreground/80 hover:underline"
              onClick={() => onChange(selectedIds.slice(0, 1))}
            >
              Keep one
            </button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function SelectedPeopleChips({
  selectedUserIds,
  peopleOptions,
  removePerson,
}: {
  selectedUserIds: string[];
  peopleOptions: PeopleOption[];
  removePerson: (id: string) => void;
}) {
  if (selectedUserIds.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {selectedUserIds.map((id, i) => {
        const person = peopleOptions.find((p) => p.user_id === id);
        if (!person) return null;
        return (
          <span
            key={id}
            className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 py-0.5 pl-1 pr-1.5 text-xs animate-in fade-in-0 zoom-in-95"
            style={{ animationDelay: `${i * 30}ms`, animationFillMode: 'both' }}
          >
            <span
              className="flex size-5 items-center justify-center rounded-full text-[9px] font-semibold text-white"
              style={{ backgroundColor: metricLineColor(i) }}
            >
              {person.initials}
            </span>
            <span className="max-w-[7rem] truncate font-medium">{person.full_name}</span>
            {selectedUserIds.length > 1 ? (
              <button
                type="button"
                aria-label={`Remove ${person.full_name}`}
                className="rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
                onClick={() => removePerson(id)}
              >
                <X className="size-3" />
              </button>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}

export type TotalSalesChartProps = {
  title?: string;
  subtitle?: string | null;
  headlineValue: number | null;
  headlineUnit: string;
  headlineDelta: number | null;
  selectedPeriod: HeroPeriod;
  onPeriodChange: (period: HeroPeriod) => void;
  chartData: HeroChartRow[];
  chartConfig: ChartConfig;
  seriesKeys: string[];
  peopleRows: HeroMetricRow[];
  peopleOptions: PeopleOption[];
  selectedUserIds: string[];
  onSelectedUserIdsChange: (ids: string[]) => void;
  availableMetrics: { key: string; label: string; description?: string }[];
  selectedMetricKey: string;
  onMetricChange: (key: string) => void;
  insufficientData?: boolean;
  insufficientMessage?: string | null;
  loading?: boolean;
  /** Extend the chart with a dotted forecast segment. */
  showForecast?: boolean;
};

export function TotalSalesChart({
  title = 'Training improvement',
  subtitle,
  headlineValue,
  headlineUnit,
  headlineDelta,
  selectedPeriod,
  onPeriodChange,
  chartData,
  chartConfig,
  seriesKeys,
  peopleRows,
  peopleOptions,
  selectedUserIds,
  onSelectedUserIdsChange,
  availableMetrics,
  selectedMetricKey,
  onMetricChange,
  insufficientData,
  insufficientMessage,
  loading,
  showForecast = false,
}: TotalSalesChartProps) {
  const deltaPositive = (headlineDelta ?? 0) >= 0;
  const deltaLabel =
    headlineDelta == null
      ? null
      : `${deltaPositive ? '+' : ''}${Math.round(headlineDelta * 10) / 10}%`;

  const removePerson = (userId: string) => {
    if (selectedUserIds.length <= 1) return;
    onSelectedUserIdsChange(selectedUserIds.filter((id) => id !== userId));
  };

  const plotted = React.useMemo(() => {
    if (!showForecast || !chartData.length) {
      return { data: chartData, useSplit: false as const };
    }
    const { data } = withForecastRows(chartData, seriesKeys);
    return { data, useSplit: true as const };
  }, [chartData, seriesKeys, showForecast]);

  return (
    <Card
      className={cn(
        'flex w-full max-w-none flex-col gap-0 overflow-hidden p-5 shadow-none animate-in fade-in-0 slide-in-from-bottom-2 duration-500',
        READINESS_CHART_CARD,
      )}
    >
      <CardHeader className="flex flex-row items-start justify-between gap-3 p-0">
        <div className="min-w-0">
          <CardTitle className="text-base font-semibold leading-none text-muted-foreground">
            {title}
          </CardTitle>
          <p className="mt-1.5 text-xs leading-snug text-muted-foreground">
            {subtitle ||
              'Day-by-day skill and practice progress for the people you select'}
          </p>
        </div>
        <PeopleMultiSelect
          options={peopleOptions}
          selectedIds={selectedUserIds}
          onChange={onSelectedUserIdsChange}
          disabled={loading || peopleOptions.length === 0}
        />
      </CardHeader>

      <CardContent className="flex flex-col gap-4 p-0 pt-4">
        <div className="flex flex-wrap items-end gap-2 pb-1">
          <span className="text-3xl font-medium tracking-tight tabular-nums transition-all duration-300">
            {loading ? '…' : formatHeadlineValue(headlineValue, headlineUnit)}
          </span>
          {deltaLabel ? (
            <Badge
              variant="outline"
              className={cn(
                'rounded-full text-xs transition-colors',
                deltaPositive
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-500'
                  : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-500',
              )}
            >
              {deltaLabel} vs start
            </Badge>
          ) : null}
          <span className="pb-0.5 text-xs text-muted-foreground">
            {selectedUserIds.length === 1 ? 'Selected rep' : 'Avg of selected people'}
          </span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="group flex w-full max-w-md -space-x-[1.5px] divide-x overflow-hidden rounded-lg border">
            {PERIODS.map((period) => (
              <button
                key={period.value}
                type="button"
                onClick={() => onPeriodChange(period.value)}
                data-active={selectedPeriod === period.value}
                className="relative flex h-7 flex-1 items-center justify-center bg-transparent text-sm font-semibold tracking-[-0.006em] text-muted-foreground outline-none transition-colors first:rounded-l-lg last:rounded-r-lg hover:bg-accent/50 data-[active=true]:bg-muted/60 data-[active=true]:text-foreground"
              >
                {period.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {availableMetrics.map((m) => {
              const active = selectedMetricKey === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  title={m.description}
                  onClick={() => onMetricChange(m.key)}
                  data-active={active}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-xs font-medium transition-all duration-200',
                    active
                      ? 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-400'
                      : 'border-transparent bg-transparent text-muted-foreground hover:bg-muted/50',
                  )}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        <SelectedPeopleChips
          selectedUserIds={selectedUserIds}
          peopleOptions={peopleOptions}
          removePerson={removePerson}
        />

        {insufficientData ? (
          <div className="flex h-[220px] w-full items-center justify-center rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)]/30 px-6 text-center animate-in fade-in-0 duration-300">
            <p className="max-w-md text-sm text-muted-foreground">
              {insufficientMessage ||
                'Not enough training activity yet. Pick reps who have practiced, or check back after sessions land.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <ChartContainer
              config={chartConfig}
              className="aspect-auto h-[240px] w-full animate-in fade-in-0 duration-500"
            >
              <LineChart
                accessibilityLayer
                data={plotted.data}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  strokeDasharray="4 4"
                  stroke="var(--color-border)"
                />
                <XAxis
                  dataKey="dateLabel"
                  tickLine={false}
                  axisLine={false}
                  minTickGap={28}
                  tick={{ fontSize: 11 }}
                />
                <YAxis hide domain={['dataMin - 5', 'dataMax + 5']} />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      indicator="line"
                      labelFormatter={(_, payload) => {
                        const row = payload?.[0]?.payload as HeroChartRow | undefined;
                        const base = row?.time
                          ? new Date(row.time + 'T12:00:00').toLocaleDateString()
                          : '';
                        return row?.__forecast ? `${base} (forecast)` : base;
                      }}
                    />
                  }
                  cursor={{ stroke: 'var(--blue)', strokeWidth: 1, strokeDasharray: '4 4' }}
                />
                {seriesKeys.map((key, i) => {
                  const color = metricLineColor(i);
                  if (plotted.useSplit) {
                    return (
                      <React.Fragment key={key}>
                        <Line
                          type="monotone"
                          dataKey={`${key}__hist`}
                          name={String(chartConfig[key]?.label ?? key)}
                          stroke={color}
                          strokeWidth={2.5}
                          connectNulls
                          dot={false}
                          isAnimationActive
                          animationDuration={700}
                          animationBegin={i * 80}
                          activeDot={{
                            r: 5,
                            fill: color,
                            stroke: '#ffffff',
                            strokeWidth: 2,
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey={`${key}__fc`}
                          name={`${String(chartConfig[key]?.label ?? key)} forecast`}
                          stroke={color}
                          strokeWidth={2}
                          strokeDasharray="5 5"
                          connectNulls
                          dot={{ r: 3.5, fill: color, strokeWidth: 0 }}
                          isAnimationActive={false}
                          legendType="none"
                        />
                      </React.Fragment>
                    );
                  }
                  return (
                    <Line
                      key={key}
                      type="monotone"
                      dataKey={key}
                      stroke={color}
                      strokeWidth={2.5}
                      connectNulls
                      dot={false}
                      isAnimationActive
                      animationDuration={700}
                      animationBegin={i * 80}
                      activeDot={{
                        r: 5,
                        fill: color,
                        stroke: '#ffffff',
                        strokeWidth: 2,
                      }}
                    />
                  );
                })}
              </LineChart>
            </ChartContainer>
            {showForecast && plotted.useSplit ? (
              <p className="text-[11px] text-muted-foreground">
                Solid line is actual practice. Dotted segment with dots is the near term forecast.
              </p>
            ) : null}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          {peopleRows.map((row, idx) => (
            <div
              key={row.key}
              className="flex items-center justify-between gap-3 rounded-lg px-1 py-1 transition-colors hover:bg-muted/40 animate-in fade-in-0 slide-in-from-left-1"
              style={{ animationDelay: `${idx * 40}ms`, animationFillMode: 'both' }}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white shadow-sm"
                  style={{ backgroundColor: row.color }}
                >
                  {row.initials || '•'}
                </span>
                <span className="truncate text-sm font-medium text-foreground/90">{row.name}</span>
              </div>
              <div className="flex shrink-0 items-center gap-4 sm:gap-6">
                <span className="text-sm font-medium tabular-nums">{row.amountLabel}</span>
                <div className="flex min-w-[4.75rem] items-center justify-end gap-1">
                  {row.isPositive ? (
                    <TrendingUp className="size-3.5 text-emerald-600" />
                  ) : (
                    <TrendingDown className="size-3.5 text-destructive" />
                  )}
                  <span
                    className={cn(
                      'text-xs font-medium',
                      row.isPositive ? 'text-emerald-600' : 'text-destructive',
                    )}
                  >
                    {row.change}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export const Component = TotalSalesChart;
