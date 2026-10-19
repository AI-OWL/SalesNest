'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  metricLineColor,
  TotalSalesChart,
  type HeroChartRow,
  type HeroMetricRow,
  type HeroPeriod,
  type PeopleOption,
} from '@/components/ui/total-sales-chart';
import type { ChartConfig } from '@/components/ui/chart';
import { fetchRepImprovement } from '@/features/dashboard/api';
import type { ImprovementMetricKey, RepImprovementResponse } from '@/features/dashboard/types';

const FALLBACK_METRICS: { key: ImprovementMetricKey; label: string; description: string }[] = [
  { key: 'readiness', label: 'Skill score', description: 'Average practice skill score (Track A)' },
  { key: 'practice', label: 'Practice volume', description: 'Practice sessions completed' },
  { key: 'completion', label: 'Module progress', description: 'Course completion momentum' },
];

const STORAGE_KEY = 'sn:overview-rep-improvement:v1';
/** Keep chart warm across route changes so revisiting overview does not refetch. */
const CHART_STALE_MS = 5 * 60_000;
const CHART_GC_MS = 30 * 60_000;

type PersistedChartState = {
  period: HeroPeriod;
  metric: ImprovementMetricKey;
  selectedUserIds: string[];
};

function readPersisted(): PersistedChartState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedChartState;
    if (!parsed?.period || !parsed?.metric) return null;
    return {
      period: parsed.period,
      metric: parsed.metric,
      selectedUserIds: Array.isArray(parsed.selectedUserIds) ? parsed.selectedUserIds.slice(0, 8) : [],
    };
  } catch {
    return null;
  }
}

function writePersisted(state: PersistedChartState) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore quota */
  }
}

function formatValue(value: number | null | undefined, unit: string): string {
  if (value == null || Number.isNaN(value)) return '—';
  if (unit === 'percent') return `${Math.round(value * 10) / 10}%`;
  if (unit === 'count') return `${Math.round(value)}`;
  return `${Math.round(value * 10) / 10}`;
}

function buildChartRows(data: RepImprovementResponse): {
  rows: HeroChartRow[];
  keys: string[];
  config: ChartConfig;
} {
  const keys = data.series.map((s) => `rep_${s.user_id}`);
  const byDate = new Map<string, HeroChartRow>();

  data.series.forEach((series, seriesIdx) => {
    const key = keys[seriesIdx]!;
    for (const point of series.points) {
      const existing = byDate.get(point.date) ?? {
        time: point.date,
        dateLabel: new Date(point.date + 'T12:00:00').toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        }),
      };
      existing[key] = point.sample_size > 0 || point.raw_value != null ? point.raw_value : null;
      byDate.set(point.date, existing);
    }
  });

  const rows = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, row]) => row);

  const config: ChartConfig = {};
  data.series.forEach((s, i) => {
    const key = keys[i]!;
    config[key] = {
      label: s.label,
      color: metricLineColor(i),
    };
  });

  return { rows, keys, config };
}

function averageCurrent(data: RepImprovementResponse): number | null {
  const vals = data.series
    .map((s) => s.current_value)
    .filter((v): v is number => v != null && !Number.isNaN(v));
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function averageDelta(data: RepImprovementResponse): number | null {
  const vals = data.series
    .map((s) => s.delta_vs_start)
    .filter((v): v is number => v != null && !Number.isNaN(v));
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function OverviewHeroChart() {
  const persisted = useMemo(() => readPersisted(), []);
  const [period, setPeriod] = useState<HeroPeriod>(persisted?.period ?? '90d');
  const [metric, setMetric] = useState<ImprovementMetricKey>(persisted?.metric ?? 'readiness');
  const [selectedUserIds, setSelectedUserIds] = useState<string[] | null>(
    persisted?.selectedUserIds?.length ? persisted.selectedUserIds : null,
  );

  const selectionKey = selectedUserIds?.length ? selectedUserIds.join(',') : 'auto';

  const chartQuery = useQuery({
    queryKey: ['dashboard', 'rep-improvement', period, metric, selectionKey],
    queryFn: () =>
      fetchRepImprovement({
        userIds: selectedUserIds?.length ? selectedUserIds : undefined,
        window: period,
        metric,
      }),
    staleTime: CHART_STALE_MS,
    gcTime: CHART_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: keepPreviousData,
  });

  const data = chartQuery.data;

  // Adopt server defaults once; avoid a second round-trip for the same payload.
  useEffect(() => {
    if (!data) return;
    if (selectedUserIds == null && data.selected_user_ids?.length) {
      setSelectedUserIds(data.selected_user_ids);
    }
  }, [data, selectedUserIds]);

  useEffect(() => {
    if (!selectedUserIds?.length) return;
    writePersisted({ period, metric, selectedUserIds });
  }, [period, metric, selectedUserIds]);

  const peopleOptions: PeopleOption[] = useMemo(() => {
    const roster = data?.reps ?? [];
    return roster.map((r) => ({
      user_id: r.user_id,
      full_name: r.full_name,
      email: r.email,
      initials: r.initials || '?',
      status: r.status,
    }));
  }, [data?.reps]);

  const onSelectedUserIdsChange = useCallback((ids: string[]) => {
    if (!ids.length) return;
    setSelectedUserIds(ids.slice(0, 8));
  }, []);

  const { rows, keys, config } = useMemo(() => {
    if (!data) return { rows: [] as HeroChartRow[], keys: [] as string[], config: {} as ChartConfig };
    return buildChartRows(data);
  }, [data]);

  const peopleRows: HeroMetricRow[] = useMemo(() => {
    if (!data) return [];
    return data.series.map((s, i) => {
      const delta = s.delta_vs_start;
      const isPositive = (delta ?? 0) >= 0;
      return {
        key: s.user_id,
        name: s.label,
        initials: s.initials,
        amountLabel: formatValue(s.current_value, data.unit),
        change:
          delta == null ? '—' : `${isPositive ? '+' : ''}${Math.round(delta * 10) / 10}%`,
        isPositive,
        color: metricLineColor(i),
        unit: data.unit,
      };
    });
  }, [data]);

  const availableMetrics = useMemo(() => {
    if (data?.available_metrics?.length) {
      return data.available_metrics.map((m) => ({
        key: m.key,
        label: m.label,
        description: m.description,
      }));
    }
    return FALLBACK_METRICS;
  }, [data?.available_metrics]);

  const activeIds = selectedUserIds ?? data?.selected_user_ids ?? [];
  const headline = data ? averageCurrent(data) : null;
  const headlineDelta = data ? averageDelta(data) : null;
  const loading = chartQuery.isLoading && !data;
  const noPeople = Boolean(data && peopleOptions.length === 0);

  const chartRows = useMemo(() => {
    if (rows.length > 0) return rows;
    if (!keys.length) return rows;
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      const iso = d.toISOString().slice(0, 10);
      const row: HeroChartRow = {
        time: iso,
        dateLabel: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      };
      for (const key of keys) row[key] = 0;
      return row;
    });
  }, [rows, keys]);

  return (
    <TotalSalesChart
      title="Training improvement"
      subtitle="How selected reps are leveling up through practice. Pick one person or compare several."
      headlineValue={headline}
      headlineUnit={data?.unit ?? 'index'}
      headlineDelta={headlineDelta}
      selectedPeriod={period}
      onPeriodChange={setPeriod}
      chartData={chartRows}
      chartConfig={config}
      seriesKeys={keys}
      peopleRows={peopleRows}
      peopleOptions={peopleOptions}
      selectedUserIds={activeIds}
      onSelectedUserIdsChange={onSelectedUserIdsChange}
      availableMetrics={availableMetrics}
      selectedMetricKey={metric}
      onMetricChange={(key) => setMetric(key as ImprovementMetricKey)}
      insufficientData={noPeople}
      insufficientMessage={
        noPeople
          ? 'Invite sales reps to start tracking day by day training improvement.'
          : data?.insufficient_data_message
      }
      loading={loading}
      showForecast
    />
  );
}
