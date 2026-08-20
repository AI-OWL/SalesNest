'use client';

import { useMemo } from 'react';
import { Bar, Cell, LabelList } from 'recharts';
import { EmptyPanel } from '@/components/analytics/analyticsUi';
import { CoursesLessonFunnelChart } from '@/components/analytics/adminPage/CoursesLessonFunnelChart';
import { CoursesLessonHealthPanel } from '@/components/analytics/adminPage/CoursesLessonHealthPanel';
import {
  ADMIN_BAR_TRACK,
  AdminChartCard,
  AdminHBarChart,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import {
  buildLessonHealthBuckets,
  buildLessonPathSteps,
  type LessonCardData,
} from '@/lib/analytics/coursesAnalyticsDerived';

const HEALTH_FILL: Record<LessonCardData['health'], string> = {
  on_track: 'var(--g)',
  at_risk: 'var(--a)',
  behind: 'var(--r)',
};

const VALUE_LABEL = {
  fill: 'var(--t2)',
  fontSize: 11,
  fontWeight: 600,
} as const;

const AXIS_LABEL_WIDTH = 148;
const MAX_ROWS = 8;

function truncate(title: string, max: number): string {
  return title.length > max ? `${title.slice(0, max - 1)}…` : title;
}

type Props = {
  lessons: LessonCardData[];
  courseTitle: string;
  onSelectLesson?: (moduleId: string) => void;
};

export function CoursesLessonsCharts({ lessons, courseTitle, onSelectLesson }: Props) {
  const pathSteps = useMemo(() => buildLessonPathSteps(lessons), [lessons]);
  const healthBuckets = useMemo(() => buildLessonHealthBuckets(lessons), [lessons]);

  const passRates = useMemo(
    () =>
      [...lessons]
        .filter((l) => l.passRate != null)
        .sort((a, b) => (a.passRate ?? 0) - (b.passRate ?? 0))
        .slice(0, MAX_ROWS)
        .map((l) => ({
          name: truncate(l.title, 26),
          full: l.title,
          passRate: l.passRate as number,
          health: l.health,
        })),
    [lessons],
  );

  const attempts = useMemo(
    () =>
      lessons
        .filter((l) => l.avgAttempts != null && l.avgAttempts > 0)
        .sort((a, b) => (b.avgAttempts ?? 0) - (a.avgAttempts ?? 0))
        .slice(0, MAX_ROWS)
        .map((l) => ({
          name: truncate(l.title, 26),
          full: l.title,
          attempts: l.avgAttempts as number,
        })),
    [lessons],
  );

  const timeSpent = useMemo(
    () =>
      lessons
        .filter((l) => l.avgMinutes != null && l.avgMinutes > 0)
        .sort((a, b) => (b.avgMinutes ?? 0) - (a.avgMinutes ?? 0))
        .slice(0, MAX_ROWS)
        .map((l) => ({
          name: truncate(l.title, 26),
          full: l.title,
          minutes: l.avgMinutes as number,
          longer: l.longerThanUsual,
        })),
    [lessons],
  );

  if (lessons.length === 0) {
    return (
      <EmptyPanel
        title="No lesson charts yet"
        hint="Pick a course with published lessons to see analytics."
      />
    );
  }

  const hasFriction = passRates.length > 0 || attempts.length > 0 || timeSpent.length > 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5 xl:items-start">
        <div className="min-w-0 xl:col-span-3">
          <CoursesLessonFunnelChart
            steps={pathSteps}
            courseTitle={courseTitle}
            onSelectLesson={onSelectLesson}
          />
        </div>
        <div className="min-w-0 xl:col-span-2">
          <CoursesLessonHealthPanel
            buckets={healthBuckets}
            totalLessons={lessons.length}
            onSelectLesson={onSelectLesson}
          />
        </div>
      </div>

      {hasFriction ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {passRates.length > 0 ? (
            <AdminChartCard
              title="Lowest pass rates"
              subtitle="Lessons to rewrite or coach on first."
              legend={[
                { label: 'On track', color: 'var(--g)' },
                { label: 'At risk', color: 'var(--a)' },
                { label: 'Behind', color: 'var(--r)' },
              ]}
              height="md"
            >
              <AdminHBarChart
                data={passRates}
                xDomain={[0, 100]}
                yWidth={AXIS_LABEL_WIDTH}
                tooltipValueLabel="Pass rate"
                tooltipSuffix="%"
                tooltipTitleKey="full"
              >
                <Bar dataKey="passRate" maxBarSize={14} radius={[0, 8, 8, 0]} background={ADMIN_BAR_TRACK}>
                  {passRates.map((d) => (
                    <Cell key={d.full} fill={HEALTH_FILL[d.health]} />
                  ))}
                  <LabelList
                    dataKey="passRate"
                    position="right"
                    offset={8}
                    style={VALUE_LABEL}
                    formatter={(v: number) => `${v}%`}
                  />
                </Bar>
              </AdminHBarChart>
            </AdminChartCard>
          ) : null}

          {attempts.length > 0 ? (
            <AdminChartCard
              title="Tries before pass"
              subtitle="High attempts = lesson may be too hard or unclear."
              height="md"
            >
              <AdminHBarChart
                data={attempts}
                yWidth={AXIS_LABEL_WIDTH}
                xAllowDecimals={false}
                tooltipValueLabel="Avg tries"
                tooltipTitleKey="full"
              >
                <Bar
                  dataKey="attempts"
                  fill="var(--a)"
                  maxBarSize={14}
                  radius={[0, 8, 8, 0]}
                  background={ADMIN_BAR_TRACK}
                >
                  <LabelList dataKey="attempts" position="right" offset={8} style={VALUE_LABEL} />
                </Bar>
              </AdminHBarChart>
            </AdminChartCard>
          ) : null}

          {timeSpent.length > 0 ? (
            <AdminChartCard
              title="Time in lesson"
              subtitle="Amber = longer than usual for your org."
              legend={[
                { label: 'Typical', color: 'var(--blue)' },
                { label: 'Longer than usual', color: 'var(--a)' },
              ]}
              height="md"
            >
              <AdminHBarChart
                data={timeSpent}
                yWidth={AXIS_LABEL_WIDTH}
                xAllowDecimals={false}
                tooltipValueLabel="Avg time"
                tooltipSuffix=" min"
                tooltipTitleKey="full"
              >
                <Bar dataKey="minutes" maxBarSize={14} radius={[0, 8, 8, 0]} background={ADMIN_BAR_TRACK}>
                  {timeSpent.map((d) => (
                    <Cell key={d.full} fill={d.longer ? 'var(--a)' : 'var(--blue)'} />
                  ))}
                  <LabelList
                    dataKey="minutes"
                    position="right"
                    offset={8}
                    style={VALUE_LABEL}
                    formatter={(v: number) => `${v}m`}
                  />
                </Bar>
              </AdminHBarChart>
            </AdminChartCard>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
