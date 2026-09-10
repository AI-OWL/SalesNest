'use client';

import { useMemo } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, ArrowDownRight, ArrowUpRight, Minus, TrendingUp } from 'lucide-react';
import {
  CardHeading,
  CHART_AXIS,
  CHART_GRID,
  CHART_H,
  ChartAreaGradientDef,
  ChartTooltip,
} from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  PeopleEmptyState,
  PeopleHeadlineStat,
  PeopleKpiTiles,
  PR,
} from '@/features/owner-portfolio/people-readiness/peopleUi';
import { CostBreakdownRow, CostNotice } from '@/features/owner-portfolio/cost-analysis/costUi';
import { formatMinutes, type CostAnalysisModel } from '@/features/owner-portfolio/cost-analysis/model';
import { cn } from '@/lib/utils';

export function ConsumptionTrendTab({ model }: { model: CostAnalysisModel }) {
  const trend = model.trend;

  const summary = useMemo(() => {
    const withData = trend.filter((point) => point.sessions > 0 || point.minutes > 0);
    const totalMinutes = trend.reduce((sum, point) => sum + point.minutes, 0);
    const peak = trend.reduce(
      (best, point) => (point.minutes > best.minutes ? point : best),
      trend[0] ?? { label: '—', minutes: 0, sessions: 0, calls: 0, month: '' },
    );
    const current = trend[trend.length - 1];
    const previous = trend[trend.length - 2];
    const delta =
      current && previous && previous.minutes > 0
        ? Math.round(((current.minutes - previous.minutes) / previous.minutes) * 100)
        : null;
    return {
      hasData: withData.length > 0,
      totalMinutes: Math.round(totalMinutes * 10) / 10,
      avgMinutes: trend.length ? Math.round((totalMinutes / trend.length) * 10) / 10 : 0,
      peak,
      current,
      delta,
    };
  }, [trend]);

  const deltaIcon =
    summary.delta == null
      ? Minus
      : summary.delta > 0
        ? ArrowUpRight
        : summary.delta < 0
          ? ArrowDownRight
          : Minus;

  if (!summary.hasData) {
    return (
      <PeoplePanel>
        <PeopleEmptyState
          icon={Activity}
          title={`No metered activity yet at ${model.branchName}`}
          detail="Consumption appears here once reps complete practice calls or work through Training Hub modules."
        />
      </PeoplePanel>
    );
  }

  const totalSlices = Math.max(
    model.practiceMinutes + model.callMinutes + model.learningMinutes,
    1,
  );

  return (
    <div className={PR.gapCards}>
      <PeopleKpiTiles
        tiles={[
          {
            label: 'Last 6 months',
            value: formatMinutes(summary.totalMinutes),
            sub: `${formatMinutes(summary.avgMinutes)} per month on average`,
            icon: TrendingUp,
            tone: 'blue',
          },
          {
            label: 'This month',
            value: formatMinutes(summary.current?.minutes ?? 0),
            sub:
              summary.delta == null
                ? 'No prior month to compare'
                : `${summary.delta > 0 ? '+' : ''}${summary.delta}% vs last month`,
            icon: deltaIcon,
            tone: summary.delta != null && summary.delta > 25 ? 'amber' : 'green',
          },
          {
            label: 'Peak month',
            value: formatMinutes(summary.peak.minutes),
            sub: `${summary.peak.label} · ${summary.peak.sessions} sessions`,
            icon: Activity,
            tone: 'neutral',
          },
        ]}
      />

      <PeoplePanel>
        <CardHeading
          icon={TrendingUp}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
          title="Consumption by month"
          subtitle="Voice minutes consumed, practice sessions completed, and milestone call attempts across the last 6 months"
        />
        <div className={cn('mt-5', CHART_H.lg)}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={trend} margin={{ top: 16, right: 16, left: 0, bottom: 8 }}>
              <defs>
                <ChartAreaGradientDef id="costMinutesFill" color="var(--blue)" topOpacity={0.28} />
              </defs>
              <CartesianGrid {...CHART_GRID} vertical={false} strokeOpacity={0.7} />
              <XAxis dataKey="label" {...CHART_AXIS} tickMargin={10} />
              <YAxis
                yAxisId="minutes"
                {...CHART_AXIS}
                width={46}
                tickMargin={8}
                tickFormatter={(value: number) => `${value}m`}
              />
              <YAxis
                yAxisId="counts"
                orientation="right"
                {...CHART_AXIS}
                width={36}
                tickMargin={8}
                allowDecimals={false}
              />
              <Tooltip content={<ChartTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                height={26}
                iconType="plainline"
                wrapperStyle={{ fontSize: 12, color: 'var(--t2)' }}
              />
              <Area
                yAxisId="minutes"
                type="monotone"
                dataKey="minutes"
                name="Voice minutes"
                stroke="var(--blue)"
                fill="url(#costMinutesFill)"
                strokeWidth={2.75}
              />
              <Bar
                yAxisId="counts"
                dataKey="sessions"
                name="Sessions"
                fill="color-mix(in oklab, var(--g) 55%, transparent)"
                radius={[4, 4, 0, 0]}
                barSize={16}
              />
              <Line
                yAxisId="counts"
                type="monotone"
                dataKey="calls"
                name="Milestone calls"
                stroke="var(--a)"
                strokeWidth={1.9}
                dot={{ r: 2.5, strokeWidth: 0 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </PeoplePanel>

      <div className="grid gap-4 lg:grid-cols-2">
        <PeoplePanel>
          <CardHeading
            title="Consumption mix"
            subtitle="Share of metered time by activity type over the whole history"
          />
          <div className="mt-5 space-y-3.5">
            <CostBreakdownRow
              label="Practice calls"
              value={`${Math.round((model.practiceMinutes / totalSlices) * 100)}%`}
              pct={(model.practiceMinutes / totalSlices) * 100}
              color="var(--blue)"
            />
            <CostBreakdownRow
              label="Milestone calls"
              value={`${Math.round((model.callMinutes / totalSlices) * 100)}%`}
              pct={(model.callMinutes / totalSlices) * 100}
              color="var(--a)"
            />
            <CostBreakdownRow
              label="In-module time"
              value={`${Math.round((model.learningMinutes / totalSlices) * 100)}%`}
              pct={(model.learningMinutes / totalSlices) * 100}
              color="var(--g)"
            />
          </div>
          <div className="mt-5 border-t border-[color:var(--line2)] pt-4">
            <CostNotice>
              Practice minutes are the metered voice driver. In-module time is self-paced study and
              is not billed as voice usage.
            </CostNotice>
          </div>
        </PeoplePanel>

        <PeoplePanel>
          <CardHeading
            title="Cost efficiency"
            subtitle="What the branch got back for the time it consumed"
          />
          <div className="mt-4">
            <PeopleHeadlineStat
              compact
              value={
                model.trainingSessions > 0
                  ? `${model.avgSessionMinutes}m`
                  : '—'
              }
              label="average practice session length in the current period"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className={cn('text-[21px] font-bold tabular-nums tracking-[-0.03em]', PR.text)}>
                {model.activeLearners > 0
                  ? formatMinutes(
                      Math.round((model.practiceMinutes / model.activeLearners) * 10) / 10,
                    )
                  : '—'}
              </p>
              <p className={cn('mt-0.5 text-[12px]', PR.faint)}>Minutes per active learner</p>
            </div>
            <div>
              <p className={cn('text-[21px] font-bold tabular-nums tracking-[-0.03em]', PR.text)}>
                {model.funnel.completed + model.funnel.graduated}
              </p>
              <p className={cn('mt-0.5 text-[12px]', PR.faint)}>Course completions earned</p>
            </div>
            <div>
              <p className={cn('text-[21px] font-bold tabular-nums tracking-[-0.03em]', PR.text)}>
                {model.callAttempts}
              </p>
              <p className={cn('mt-0.5 text-[12px]', PR.faint)}>Milestone call attempts</p>
            </div>
            <div>
              <p className={cn('text-[21px] font-bold tabular-nums tracking-[-0.03em]', PR.text)}>
                {model.quizAttempts}
              </p>
              <p className={cn('mt-0.5 text-[12px]', PR.faint)}>Quiz attempts</p>
            </div>
          </div>
        </PeoplePanel>
      </div>
    </div>
  );
}
