'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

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
  const [period, setPeriod] = useState<HeroPeriod>('90d');
  const [metric, setMetric] = useState<ImprovementMetricKey>('readiness');
  const [selectedUserIds, setSelectedUserIds] = useState<string[] | null>(null);
  const [bootstrapped, setBootstrapped] = useState(false);

  // First fetch without user filter so the API returns default active reps + full roster
  const bootstrapQuery = useQuery({
    queryKey: ['dashboard', 'rep-improvement', 'bootstrap', period, metric],
    queryFn: () => fetchRepImprovement({ window: period, metric }),
    enabled: !bootstrapped,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (bootstrapped || !bootstrapQuery.data) return;
    const ids = bootstrapQuery.data.selected_user_ids?.length
      ? bootstrapQuery.data.selected_user_ids
      : bootstrapQuery.data.reps.slice(0, 4).map((r) => r.user_id);
    setSelectedUserIds(ids.length ? ids : []);
    setBootstrapped(true);
  }, [bootstrapQuery.data, bootstrapped]);

  const activeIds = selectedUserIds ?? [];

  const chartQuery = useQuery({
    queryKey: ['dashboard', 'rep-improvement', period, metric, activeIds.join(',')],
    queryFn: () =>
      fetchRepImprovement({
        userIds: activeIds.length ? activeIds : undefined,
        window: period,
        metric,
      }),
    enabled: bootstrapped && activeIds.length > 0,
    staleTime: 20_000,
    placeholderData: (prev) => prev,
  });

  const data = chartQuery.data ?? (bootstrapped ? undefined : bootstrapQuery.data);

  const peopleOptions: PeopleOption[] = useMemo(() => {
    const roster = data?.reps ?? bootstrapQuery.data?.reps ?? [];
    return roster.map((r) => ({
      user_id: r.user_id,
      full_name: r.full_name,
      email: r.email,
      initials: r.initials || '?',
      status: r.status,
    }));
  }, [data?.reps, bootstrapQuery.data?.reps]);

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

  const headline = data ? averageCurrent(data) : null;
  const headlineDelta = data ? averageDelta(data) : null;
  const loading =
    (!bootstrapped && bootstrapQuery.isLoading) ||
    (bootstrapped && chartQuery.isLoading && !data);
  const noPeople = bootstrapped && peopleOptions.length === 0;

  // Keep a colored baseline when selected reps have no samples yet.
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
