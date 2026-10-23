'use client';

import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  ChartTooltip,
  EmptyPanel,
} from '@/components/analytics/analyticsUi';
import { AdminSurfacePanel } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { useChartMotion } from '@/components/analytics/ui/chartMotion';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import {
  buildBandPie,
  buildModePie,
  buildMultiRepScoreTrend,
  buildMultiRepSessionTrend,
  buildRepCompareBars,
  type VoiceCompareSeriesMeta,
} from '@/lib/analytics/voiceAnalyticsDerived';
import { Activity, BarChart3, PieChart as PieIcon } from 'lucide-react';

function SeriesLegend({ series }: { series: VoiceCompareSeriesMeta[] }) {
  if (series.length === 0) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
      {series.map((s) => (
        <li key={s.userId} className="inline-flex items-center gap-1.5 text-sn-xs text-[color:var(--t2)]">
          <span className="size-2 rounded-full" style={{ background: s.color }} />
          <span className="max-w-[9rem] truncate">{s.name}</span>
        </li>
      ))}
    </ul>
  );
}

export function VoiceRepSessionCompareChart({
  data,
  userIds,
}: {
  data: VoiceLiveAnalyticsPayload;
  userIds: string[];
}) {
  const chartMotion = useChartMotion();
  const { rows, series } = useMemo(
    () => buildMultiRepSessionTrend(data, userIds),
    [data, userIds],
  );
  const hasData = rows.some((r) => series.some((s) => Number(r[s.key] ?? 0) > 0));

  return (
    <AdminSurfacePanel
      icon={Activity}
      iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
      title="Sessions over time"
      subtitle="Daily practice volume by selected rep"
      className="h-full"
    >
      {!hasData ? (
        <EmptyPanel
          title="No sessions in range"
          hint="Pick reps who practiced in this period, or widen the date range."
          minHeight={0}
        />
      ) : (
        <>
          <div className="h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...CHART_GRID} />
                <XAxis dataKey="label" {...CHART_AXIS} interval="preserveStartEnd" minTickGap={28} />
                <YAxis {...CHART_AXIS} width={32} allowDecimals={false} />
                <Tooltip content={<ChartTooltip />} cursor={CHART_CURSOR} />
                {series.map((s) => (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.name}
                    stroke={s.color}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 3 }}
                    isAnimationActive={chartMotion.isAnimationActive}
                    animationDuration={chartMotion.animationDuration}
                    animationEasing={chartMotion.animationEasing}
                    animationBegin={chartMotion.animationBegin}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <SeriesLegend series={series} />
        </>
      )}
    </AdminSurfacePanel>
  );
}

export function VoiceRepScoreCompareChart({
  data,
  userIds,
}: {
  data: VoiceLiveAnalyticsPayload;
  userIds: string[];
}) {
  const chartMotion = useChartMotion();
  const { rows, series } = useMemo(
    () => buildMultiRepScoreTrend(data, userIds),
    [data, userIds],
  );
  const hasData = rows.some((r) => series.some((s) => r[s.key] != null));

  return (
    <AdminSurfacePanel
      icon={Activity}
      iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
      title="Score trend"
      subtitle="Daily average score by selected rep"
      className="h-full"
    >
      {!hasData ? (
        <EmptyPanel
          title="No scored sessions"
          hint="Scores appear after practice conversations are graded."
          minHeight={0}
        />
      ) : (
        <>
          <div className="h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...CHART_GRID} />
                <XAxis dataKey="label" {...CHART_AXIS} interval="preserveStartEnd" minTickGap={28} />
                <YAxis {...CHART_AXIS} width={32} domain={[0, 100]} />
                <Tooltip content={<ChartTooltip />} cursor={CHART_CURSOR} />
                {series.map((s) => (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.name}
                    stroke={s.color}
                    strokeWidth={2}
                    dot={{ r: 2.5 }}
                    activeDot={{ r: 4 }}
                    isAnimationActive={chartMotion.isAnimationActive}
                    animationDuration={chartMotion.animationDuration}
                    animationEasing={chartMotion.animationEasing}
                    animationBegin={chartMotion.animationBegin}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <SeriesLegend series={series} />
        </>
      )}
    </AdminSurfacePanel>
  );
}

export function VoiceRepScoreBarChart({
  data,
  userIds,
  onRepClick,
}: {
  data: VoiceLiveAnalyticsPayload;
  userIds: string[];
  onRepClick?: (userId: string) => void;
}) {
  const chartMotion = useChartMotion();
  const bars = useMemo(() => buildRepCompareBars(data, userIds), [data, userIds]);
  const hasScores = bars.some((b) => b.avgScore != null);

  return (
    <AdminSurfacePanel
      icon={BarChart3}
      iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
      title="Avg score by rep"
      subtitle="Side-by-side average in this range"
      className="h-full"
    >
      {!hasScores ? (
        <EmptyPanel title="No scores yet" hint="Select reps with graded practice." minHeight={0} />
      ) : (
        <div className="h-[240px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={bars}
              margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
              onClick={(state) => {
                const id = (state?.activePayload?.[0]?.payload as { userId?: string } | undefined)
                  ?.userId;
                if (id && onRepClick) onRepClick(id);
              }}
            >
              <CartesianGrid {...CHART_GRID} />
              <XAxis dataKey="shortName" {...CHART_AXIS} interval={0} tick={{ fontSize: 11 }} />
              <YAxis {...CHART_AXIS} width={32} domain={[0, 100]} />
              <Tooltip content={<ChartTooltip />} cursor={CHART_CURSOR} />
              <Bar
                dataKey="avgScore"
                name="Avg score"
                radius={[6, 6, 0, 0]}
                isAnimationActive={chartMotion.isAnimationActive}
                animationDuration={chartMotion.animationDuration}
                animationEasing={chartMotion.animationEasing}
                animationBegin={chartMotion.animationBegin}
                cursor={onRepClick ? 'pointer' : undefined}
              >
                {bars.map((b) => (
                  <Cell key={b.userId} fill={b.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </AdminSurfacePanel>
  );
}

export function VoiceRepVolumeBarChart({
  data,
  userIds,
}: {
  data: VoiceLiveAnalyticsPayload;
  userIds: string[];
}) {
  const chartMotion = useChartMotion();
  const bars = useMemo(() => buildRepCompareBars(data, userIds), [data, userIds]);
  const hasSessions = bars.some((b) => b.sessions > 0);

  return (
    <AdminSurfacePanel
      icon={BarChart3}
      iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
      title="Sessions by rep"
      subtitle="Total practice started in this range"
      className="h-full"
    >
      {!hasSessions ? (
        <EmptyPanel title="No sessions" hint="Widen the range or pick other reps." minHeight={0} />
      ) : (
        <div className="h-[240px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={bars} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
              <CartesianGrid {...CHART_GRID} />
              <XAxis dataKey="shortName" {...CHART_AXIS} interval={0} tick={{ fontSize: 11 }} />
              <YAxis {...CHART_AXIS} width={32} allowDecimals={false} />
              <Tooltip content={<ChartTooltip />} cursor={CHART_CURSOR} />
              <Bar
                dataKey="sessions"
                name="Sessions"
                radius={[6, 6, 0, 0]}
                isAnimationActive={chartMotion.isAnimationActive}
                animationDuration={chartMotion.animationDuration}
                animationEasing={chartMotion.animationEasing}
                animationBegin={chartMotion.animationBegin}
              >
                {bars.map((b) => (
                  <Cell key={b.userId} fill={b.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </AdminSurfacePanel>
  );
}

function DonutPanel({
  title,
  subtitle,
  slices,
  emptyTitle,
  emptyHint,
}: {
  title: string;
  subtitle: string;
  slices: { key: string; name: string; value: number; fill: string }[];
  emptyTitle: string;
  emptyHint: string;
}) {
  const chartMotion = useChartMotion();
  const total = slices.reduce((n, s) => n + s.value, 0);

  return (
    <AdminSurfacePanel
      icon={PieIcon}
      iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
      title={title}
      subtitle={subtitle}
      className="h-full"
    >
      {total === 0 ? (
        <EmptyPanel title={emptyTitle} hint={emptyHint} minHeight={0} />
      ) : (
        <div className="flex min-h-[220px] items-center gap-4">
          <div className="h-[180px] w-[180px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={72}
                  strokeWidth={0}
                  paddingAngle={2}
                  isAnimationActive={chartMotion.isAnimationActive}
                >
                  {slices.map((s) => (
                    <Cell key={s.key} fill={s.fill} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
                <Legend content={() => null} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="min-w-0 flex-1 space-y-2">
            {slices.map((s) => {
              const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
              return (
                <li key={s.key} className="flex items-center justify-between gap-2 text-sn-xs">
                  <span className="flex min-w-0 items-center gap-1.5 text-[color:var(--t2)]">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: s.fill }} />
                    <span className="truncate">{s.name}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[color:var(--t1)]">
                    {s.value} · {pct}%
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </AdminSurfacePanel>
  );
}

export function VoiceScoreBandPie({ data }: { data: VoiceLiveAnalyticsPayload }) {
  const slices = useMemo(() => buildBandPie(data), [data]);
  return (
    <DonutPanel
      title="Score distribution"
      subtitle="Needs coaching · Solid · Strong"
      slices={slices}
      emptyTitle="No scored bands"
      emptyHint="Graded sessions unlock this mix."
    />
  );
}

export function VoiceModePie({ data }: { data: VoiceLiveAnalyticsPayload }) {
  const slices = useMemo(() => buildModePie(data), [data]);
  return (
    <DonutPanel
      title="Voice vs text"
      subtitle="Channel mix for the selection"
      slices={slices}
      emptyTitle="No channel mix"
      emptyHint="Practice sessions will appear here."
    />
  );
}
