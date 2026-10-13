'use client';

import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CHART_AREA_STROKE_WIDTH,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  CHART_SPARSE_MIN_POINTS,
  ChartAreaGradientDef,
  ChartTooltip,
  EmptyPanel,
  SparseChartSummary,
} from '@/components/analytics/analyticsUi';
import { AdminSurfacePanel } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { VoiceVolumePoint } from '@/lib/analytics/voiceAnalyticsDerived';
import { useChartMotion } from '@/components/analytics/ui/chartMotion';
import { Activity } from 'lucide-react';

type Props = {
  series: VoiceVolumePoint[];
};

export function VoicePracticeTrendChart({ series }: Props) {
  const chartMotion = useChartMotion();
  const activeDays = useMemo(() => series.filter((d) => d.sessions > 0), [series]);
  const hasVolume = activeDays.length > 0;
  const hasScores = series.some((d) => d.avgScore != null);
  const totalSessions = useMemo(
    () => series.reduce((sum, d) => sum + d.sessions, 0),
    [series],
  );
  const scoredPoints = useMemo(
    () => series.filter((d) => d.avgScore != null),
    [series],
  );
  const latestScore = scoredPoints[scoredPoints.length - 1]?.avgScore ?? null;
  const priorScore =
    scoredPoints.length >= 2 ? scoredPoints[scoredPoints.length - 2]?.avgScore ?? null : null;
  const scoreDelta =
    latestScore != null && priorScore != null ? latestScore - priorScore : null;
  const peak = useMemo(() => {
    if (activeDays.length === 0) return null;
    return activeDays.reduce((best, d) => (d.sessions > best.sessions ? d : best), activeDays[0]!);
  }, [activeDays]);

  if (series.length === 0) {
    return (
      <AdminSurfacePanel
        icon={Activity}
        iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
        title="Practice activity"
        subtitle="Daily sessions and average score"
        className="h-full"
      >
        <EmptyPanel title="No data in range" hint="Sessions appear when reps use the training hub." minHeight={0} />
      </AdminSurfacePanel>
    );
  }

  return (
    <AdminSurfacePanel
      icon={Activity}
      iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
      title="Practice activity"
      subtitle={
        peak
          ? `Peak ${peak.sessions} sessions on ${peak.label}${
              scoreDelta != null
                ? ` · score ${scoreDelta > 0 ? '+' : ''}${scoreDelta} vs prior day`
                : latestScore != null
                  ? ` · latest avg ${latestScore}`
                  : ''
            }`
          : 'Sessions per day with average score overlay'
      }
      className="h-full"
    >
      {!hasVolume ? (
        <EmptyPanel
          title="No practice in this window"
          hint="Sessions show here when reps start training hub practice."
          minHeight={0}
        />
      ) : activeDays.length < CHART_SPARSE_MIN_POINTS ? (
        <SparseChartSummary
          title="Not enough activity days for a trend chart yet"
          hint={`Only ${activeDays.length} day${activeDays.length === 1 ? '' : 's'} with sessions — the full chart unlocks at ${CHART_SPARSE_MIN_POINTS}+.`}
          rows={[
            { label: 'Sessions in range', value: totalSessions.toLocaleString() },
            { label: 'Active days', value: String(activeDays.length) },
            ...(latestScore != null
              ? [{ label: 'Latest avg score', value: String(latestScore) }]
              : []),
          ]}
        />
      ) : (
        <>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <defs>
                  <ChartAreaGradientDef id="voiceSessionsFill" topOpacity={0.22} />
                  <ChartAreaGradientDef id="voiceScoreFill" color="var(--blue)" topOpacity={0.2} />
                </defs>
                <CartesianGrid {...CHART_GRID} vertical={false} />
                <XAxis dataKey="label" {...CHART_AXIS} tickMargin={8} />
                <YAxis yAxisId="sessions" allowDecimals={false} {...CHART_AXIS} width={32} />
                {hasScores ? (
                  <YAxis
                    yAxisId="score"
                    orientation="right"
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}`}
                    {...CHART_AXIS}
                    width={28}
                  />
                ) : null}
                <Tooltip content={<ChartTooltip />} cursor={CHART_CURSOR} />
                <Legend
                  verticalAlign="top"
                  height={28}
                  iconType="circle"
                  iconSize={8}
                  formatter={(value) => (
                    <span className="text-sn-xs text-[color:var(--t2)]">{value}</span>
                  )}
                />
                <Area
                  yAxisId="sessions"
                  type="monotone"
                  dataKey="sessions"
                  name="Sessions"
                  stroke="var(--blue)"
                  strokeWidth={CHART_AREA_STROKE_WIDTH}
                  fill="url(#voiceSessionsFill)"
                  dot={false}
                  isAnimationActive={chartMotion.isAnimationActive}
                  animationDuration={chartMotion.animationDuration}
                  animationEasing={chartMotion.animationEasing}
                />
                {hasScores ? (
                  <Area
                    yAxisId="score"
                    type="monotone"
                    dataKey="avgScore"
                    name="Avg score"
                    stroke="var(--blue)"
                    strokeWidth={CHART_AREA_STROKE_WIDTH}
                    fill="url(#voiceScoreFill)"
                    dot={false}
                    isAnimationActive={chartMotion.isAnimationActive}
                    animationDuration={chartMotion.animationDuration}
                    animationEasing={chartMotion.animationEasing}
                    connectNulls
                  />
                ) : null}
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[color:var(--line2)] pt-3">
            <InsightStat label="Sessions" value={totalSessions.toLocaleString()} />
            <InsightStat label="Active days" value={String(activeDays.length)} />
            <InsightStat
              label="Latest avg"
              value={latestScore == null ? '0' : String(latestScore)}
              accent={
                scoreDelta == null
                  ? undefined
                  : scoreDelta > 0
                    ? 'up'
                    : scoreDelta < 0
                      ? 'down'
                      : undefined
              }
            />
          </div>
        </>
      )}
    </AdminSurfacePanel>
  );
}

function InsightStat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: 'up' | 'down';
}) {
  return (
    <div className="rounded-[10px] bg-[color:var(--s2)]/45 px-3 py-2">
      <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
        {label}
      </p>
      <p
        className={
          accent === 'up'
            ? 'mt-0.5 text-sn-base font-semibold tabular-nums text-[color:var(--g)]'
            : accent === 'down'
              ? 'mt-0.5 text-sn-base font-semibold tabular-nums text-[color:var(--r)]'
              : 'mt-0.5 text-sn-base font-semibold tabular-nums text-[color:var(--t1)]'
        }
      >
        {value}
      </p>
    </div>
  );
}
