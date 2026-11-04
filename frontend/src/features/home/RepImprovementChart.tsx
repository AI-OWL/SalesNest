'use client';

import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { TotalSalesChart, type HeroChartRow, type HeroPeriod } from '@/components/ui/total-sales-chart';
import type { ChartConfig } from '@/components/ui/chart';
import { buildImprovementChartRows } from '@/components/workspace/OverviewHeroChart';
import { fetchMyRepImprovement } from '@/features/dashboard/api';
import type { ImprovementMetricKey } from '@/features/dashboard/types';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

const REP_METRICS: { key: ImprovementMetricKey; label: string; description: string }[] = [
  { key: 'readiness', label: 'Skill score', description: 'Your average practice skill score' },
  { key: 'practice', label: 'Practice volume', description: 'Practice sessions you completed' },
  { key: 'completion', label: 'Module progress', description: 'Your course completion momentum' },
];

const SUBTITLE: Record<ImprovementMetricKey, string> = {
  readiness: 'How your skill score moves day by day in the selected period.',
  practice: 'How many practice sessions you complete over time.',
  completion: 'How fast you move through your course modules.',
};

/** Admin overview "Training improvement" chart, scoped to the signed-in rep. */
export function RepImprovementChart({
  className,
  title = 'Your training improvement',
  subtitle,
  defaultPeriod = '90d',
  defaultMetric = 'readiness',
  hideMetricPicker = false,
}: {
  className?: string;
  title?: string;
  subtitle?: string;
  defaultPeriod?: HeroPeriod;
  defaultMetric?: ImprovementMetricKey;
  hideMetricPicker?: boolean;
}) {
  const userId = useAuthStore((s) => s.user?.id);
  const [period, setPeriod] = useState<HeroPeriod>(defaultPeriod);
  const [metric, setMetric] = useState<ImprovementMetricKey>(defaultMetric);

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', 'rep-improvement-me', userId, period, metric],
    queryFn: () => fetchMyRepImprovement({ window: period, metric }),
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });

  const { rows, keys, config } = useMemo(() => {
    if (!data) return { rows: [] as HeroChartRow[], keys: [] as string[], config: {} as ChartConfig };
    const built = buildImprovementChartRows(data);
    const key = built.keys[0];
    if (key) built.config[key] = { label: 'You', color: 'var(--blue)' };
    return built;
  }, [data]);

  const series = data?.series[0];

  return (
    <div className={cn('min-w-0', className)}>
      <TotalSalesChart
        title={title}
        subtitle={subtitle ?? SUBTITLE[metric]}
        headlineValue={series?.current_value ?? null}
        headlineUnit={data?.unit ?? 'index'}
        headlineDelta={series?.delta_vs_start ?? null}
        headlineCaption="Your latest"
        selectedPeriod={period}
        onPeriodChange={setPeriod}
        chartData={rows}
        chartConfig={config}
        seriesKeys={keys}
        peopleRows={[]}
        peopleOptions={[]}
        selectedUserIds={data?.selected_user_ids ?? []}
        onSelectedUserIdsChange={() => undefined}
        availableMetrics={hideMetricPicker ? [] : REP_METRICS}
        selectedMetricKey={metric}
        onMetricChange={(key) => setMetric(key as ImprovementMetricKey)}
        insufficientData={Boolean(data?.insufficient_data)}
        insufficientMessage={data?.insufficient_data_message}
        loading={isLoading && !data}
        hidePeoplePicker
        showForecast
      />
    </div>
  );
}
