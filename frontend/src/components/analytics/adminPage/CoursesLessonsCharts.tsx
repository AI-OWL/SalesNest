'use client';

import { useMemo } from 'react';
import { Bar, Cell, LabelList } from 'recharts';
import { EmptyPanel } from '@/components/analytics/analyticsUi';
import { CoursesLessonFunnelChart } from '@/components/analytics/adminPage/CoursesLessonFunnelChart';
import { CoursesLessonHealthPanel } from '@/components/analytics/adminPage/CoursesLessonHealthPanel';
import {
  ADMIN_BAR_TRACK,
  ADMIN_DENSE_GAP,
  ADMIN_SPLIT_3_2_GRID,
  AdminChartCard,
  AdminHBarChart,
  AdminSplitCol,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import {
  buildLessonHealthBuckets,
  buildLessonPathSteps,
  type LessonCardData,
} from '@/lib/analytics/coursesAnalyticsDerived';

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
        hint="Pick a published course with lessons to see funnel, health, and friction."
      />
    );
  }

  const hasFriction = attempts.length > 0 || timeSpent.length > 0;

  return (
    <div className="space-y-3.5">
      <div className={ADMIN_SPLIT_3_2_GRID}>
        <AdminSplitCol span={3}>
          <CoursesLessonFunnelChart
            steps={pathSteps}
            courseTitle={courseTitle}
            onSelectLesson={onSelectLesson}
          />
        </AdminSplitCol>
        <AdminSplitCol span={2}>
          <CoursesLessonHealthPanel
            buckets={healthBuckets}
            totalLessons={lessons.length}
            onSelectLesson={onSelectLesson}
          />
        </AdminSplitCol>
      </div>

      {hasFriction ? (
        <div className={`grid grid-cols-1 lg:grid-cols-2 ${ADMIN_DENSE_GAP}`}>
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
