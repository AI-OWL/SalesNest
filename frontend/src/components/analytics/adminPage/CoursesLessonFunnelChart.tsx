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
  AnalyticsCard,
  CardHeading,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  ChartTooltip,
  EmptyPanel,
} from '@/components/analytics/analyticsUi';
import type { LessonPathStep } from '@/lib/analytics/coursesAnalyticsDerived';

type Props = {
  steps: LessonPathStep[];
  courseTitle: string;
  onSelectLesson?: (moduleId: string) => void;
};

function truncate(title: string, max: number): string {
  return title.length > max ? `${title.slice(0, max - 1)}…` : title;
}

export function CoursesLessonFunnelChart({ steps, courseTitle, onSelectLesson }: Props) {
  const chartData = useMemo(
    () =>
      steps.map((s, idx) => ({
        idx: String(idx + 1).padStart(2, '0'),
        label: truncate(s.title, 14),
        full: s.title,
        moduleId: s.moduleId,
        started: s.startedPct,
        passed: s.passedPct,
        drop: s.dropPct,
      })),
    [steps],
  );

  const biggestDrop = useMemo(() => {
    let best: { title: string; drop: number } | null = null;
    for (const s of steps) {
      if (s.dropPct != null && s.dropPct > 0 && (best == null || s.dropPct > best.drop)) {
        best = { title: s.title, drop: s.dropPct };
      }
    }
    return best;
  }, [steps]);

  if (steps.length === 0) {
    return (
      <AnalyticsCard>
        <CardHeading title="Lesson reach" subtitle={courseTitle} />
        <EmptyPanel title="No lessons yet" hint="Publish lessons to see the funnel." minHeight={0} />
      </AnalyticsCard>
    );
  }

  const hasData = chartData.some((d) => d.started > 0 || d.passed > 0);

  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col">
      <CardHeading
        title="Lesson reach"
        subtitle={
          biggestDrop
            ? `Steepest drop before "${truncate(biggestDrop.title, 36)}" (−${biggestDrop.drop}% reach).`
            : `${courseTitle} — % of assigned reps who start vs pass, in training order.`
        }
      />
      {!hasData ? (
        <EmptyPanel title="No activity yet" hint="The funnel fills when reps begin lessons." minHeight={0} />
      ) : (
        <>
          <div className="mt-4 h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                onClick={(state) => {
                  const payload = state?.activePayload?.[0]?.payload as { moduleId?: string } | undefined;
                  if (payload?.moduleId) onSelectLesson?.(payload.moduleId);
                }}
                style={{ cursor: onSelectLesson ? 'pointer' : undefined }}
              >
                <defs>
                  <linearGradient id="courseStartedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="coursePassedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--g)" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="var(--g)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...CHART_GRID} vertical={false} />
                <XAxis dataKey="idx" {...CHART_AXIS} tickMargin={8} />
                <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} {...CHART_AXIS} width={36} />
                <Tooltip
                  cursor={CHART_CURSOR}
                  content={<ChartTooltip titleKey="full" suffix="%" />}
                />
                <Legend
                  verticalAlign="top"
                  height={28}
                  iconType="circle"
                  iconSize={8}
                  formatter={(value) => (
                    <span className="text-[12px] text-[color:var(--t2)]">{value}</span>
                  )}
                />
                <Area
                  type="monotone"
                  dataKey="started"
                  name="Started"
                  stroke="var(--blue)"
                  strokeWidth={2}
                  fill="url(#courseStartedFill)"
                  dot={{ r: 3, strokeWidth: 0, fill: 'var(--blue)' }}
                  activeDot={{ r: 5 }}
                />
                <Area
                  type="monotone"
                  dataKey="passed"
                  name="Passed"
                  stroke="var(--g)"
                  strokeWidth={2}
                  fill="url(#coursePassedFill)"
                  dot={{ r: 3, strokeWidth: 0, fill: 'var(--g)' }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[11px] text-[color:var(--t3)]">
            Lesson order on the x-axis · click a point to open lesson details
          </p>
        </>
      )}
    </AnalyticsCard>
  );
}
