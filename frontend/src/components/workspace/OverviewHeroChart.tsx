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
const DATA_CACHE_PREFIX = 'sn:overview-rep-improvement-data:v1:';
/** Keep chart warm across route changes so revisiting overview does not refetch. */
const CHART_STALE_MS = 15 * 60_000;
const CHART_GC_MS = 60 * 60_000;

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

function chartDataCacheKey(
  period: HeroPeriod,
  metric: ImprovementMetricKey,
  selectionKey: string,
): string {
  return `${DATA_CACHE_PREFIX}${period}:${metric}:${selectionKey}`;
}

function readChartDataCache(key: string): RepImprovementResponse | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return undefined;
    return JSON.parse(raw) as RepImprovementResponse;
  } catch {
    return undefined;
  }
}

function writeChartDataCache(key: string, data: RepImprovementResponse) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(key, JSON.stringify(data));
  } catch {
    /* ignore quota */
  }
}

export function formatImprovementValue(value: number | null | undefined, unit: string): string {
  if (value == null || Number.isNaN(value)) return 'None';
  if (unit === 'percent') return `${Math.round(value * 10) / 10}%`;
  if (unit === 'count') return `${Math.round(value)}`;
  return `${Math.round(value * 10) / 10}`;
}

export function buildImprovementChartRows(data: RepImprovementResponse): {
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
      let value =
        point.sample_size > 0 || point.raw_value != null ? point.raw_value : null;
      // Skill / progress metrics are 0–100; clamp bad outliers that break the Y axis.
      if (
        value != null &&
        (data.unit === 'index' || data.unit === 'percent') &&
        (value < 0 || value > 100)
      ) {
        value = Math.max(0, Math.min(100, value));
      }
      existing[key] = value;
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
  /** Explicit picks (persisted or user). Null = let the API auto-select; do not refetch when adopting defaults. */
  const [userPickedIds, setUserPickedIds] = useState<string[] | null>(
    persisted?.selectedUserIds?.length ? persisted.selectedUserIds : null,
  );
  const [serverDefaultIds, setServerDefaultIds] = useState<string[] | null>(null);

  const selectedUserIds = userPickedIds ?? serverDefaultIds;
  const selectionKey = userPickedIds?.length ? userPickedIds.join(',') : 'auto';
  const dataCacheKey = chartDataCacheKey(period, metric, selectionKey);
  const cachedChart = useMemo(() => readChartDataCache(dataCacheKey), [dataCacheKey]);

  const chartQuery = useQuery({
    queryKey: ['dashboard', 'rep-improvement', period, metric, selectionKey],
    queryFn: async () => {
      const next = await fetchRepImprovement({
        userIds: userPickedIds?.length ? userPickedIds : undefined,
        window: period,
        metric,
      });
      writeChartDataCache(dataCacheKey, next);
      return next;
    },
    staleTime: CHART_STALE_MS,
    gcTime: CHART_GC_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    placeholderData: keepPreviousData,
    initialData: cachedChart,
    initialDataUpdatedAt: cachedChart ? 0 : undefined,
  });

  const data = chartQuery.data;

  // Adopt server defaults for the people picker only — keep query key on `auto` to avoid a second fetch.
  useEffect(() => {
    if (!data) return;
    const rosterIds = new Set((data.reps ?? []).map((r) => r.user_id));
    const serverIds = data.selected_user_ids ?? [];
    if (userPickedIds == null) {
      if (serverIds.length) setServerDefaultIds(serverIds);
      return;
    }
    const stillValid = userPickedIds.filter((id) => rosterIds.has(id));
    if (stillValid.length === 0 && (serverIds.length || rosterIds.size > 0)) {
      setUserPickedIds(
        serverIds.length ? serverIds : [...rosterIds].slice(0, 2),
      );
      return;
    }
    if (stillValid.length !== userPickedIds.length) {
      setUserPickedIds(stillValid);
    }
  }, [data, userPickedIds]);

  useEffect(() => {
    if (!userPickedIds?.length) return;
    writePersisted({ period, metric, selectedUserIds: userPickedIds });
  }, [period, metric, userPickedIds]);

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
    setUserPickedIds(ids.slice(0, 8));
  }, []);

  const { rows, keys, config } = useMemo(() => {
    if (!data) return { rows: [] as HeroChartRow[], keys: [] as string[], config: {} as ChartConfig };
    return buildImprovementChartRows(data);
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
        amountLabel: formatImprovementValue(s.current_value, data.unit),
        change:
          delta == null ? 'None' : `${isPositive ? '+' : ''}${Math.round(delta * 10) / 10}%`,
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
