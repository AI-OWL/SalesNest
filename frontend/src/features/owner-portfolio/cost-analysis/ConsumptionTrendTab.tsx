'use client';

import { useMemo } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, TrendingUp } from 'lucide-react';
import {
  CardHeading,
  CHART_AXIS,
  CHART_GRID,
  CHART_H,
  ChartAreaGradientDef,
  ChartTooltip,
} from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { CostFact } from '@/features/owner-portfolio/cost-analysis/costUi';
import { formatMinutes, type CostAnalysisModel } from '@/features/owner-portfolio/cost-analysis/model';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleEmptyState, PR } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { cn } from '@/lib/utils';

export function ConsumptionTrendTab({ model }: { model: CostAnalysisModel }) {
  const trend = model.trend;

  const summary = useMemo(() => {
    const withData = trend.filter((point) => point.sessions > 0 || point.minutes > 0);
    const totalMinutes = trend.reduce((sum, point) => sum + point.minutes, 0);
    const peak = trend.reduce(
      (best, point) => (point.minutes > best.minutes ? point : best),
      trend[0] ?? { label: '0', minutes: 0, sessions: 0, calls: 0, month: '' },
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
      peak,
      current,
      delta,
    };
  }, [trend]);

  if (!summary.hasData) {
    return (
      <PeoplePanel>
        <PeopleEmptyState
          icon={Activity}
          title={`No activity yet at ${model.branchName}`}
          detail="Minutes and sessions appear here after practice calls or Training Hub work."
        />
      </PeoplePanel>
    );
  }

  return (
    <div className={PR.gapCards}>
      <PeoplePanel>
        <CardHeading
          icon={TrendingUp}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
          title="Monthly consumption"
          subtitle="Voice minutes and practice sessions over the last 6 months"
        />
        <div className="mt-5 grid grid-cols-3 gap-4 border-b border-[color:var(--line2)] pb-5">
          <CostFact label="Last 6 months" value={formatMinutes(summary.totalMinutes)} />
          <CostFact
            label="This month"
            value={
              summary.delta == null
                ? formatMinutes(summary.current?.minutes ?? 0)
                : `${formatMinutes(summary.current?.minutes ?? 0)} (${summary.delta > 0 ? '+' : ''}${summary.delta}%)`
            }
          />
          <CostFact label={`Peak · ${summary.peak.label}`} value={formatMinutes(summary.peak.minutes)} />
        </div>
        <div className={cn('mt-5', CHART_H.lg)}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={trend} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
              <defs>
                <ChartAreaGradientDef id="costMinutesFill" color="var(--blue)" topOpacity={0.22} />
              </defs>
              <CartesianGrid {...CHART_GRID} vertical={false} strokeOpacity={0.7} />
              <XAxis dataKey="label" {...CHART_AXIS} tickMargin={10} />
              <YAxis {...CHART_AXIS} width={42} tickMargin={8} />
              <Tooltip content={<ChartTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                height={24}
                iconType="plainline"
                wrapperStyle={{ fontSize: 12, color: 'var(--t2)' }}
              />
              <Area
                type="monotone"
                dataKey="minutes"
                name="Minutes"
                stroke="var(--blue)"
                fill="url(#costMinutesFill)"
                strokeWidth={2}
              />
              <Line
                type="monotone"
                dataKey="sessions"
                name="Sessions"
                stroke="var(--g)"
                strokeWidth={1.75}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </PeoplePanel>
    </div>
  );
}
