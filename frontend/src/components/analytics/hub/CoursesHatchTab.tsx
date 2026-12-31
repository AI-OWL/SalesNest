'use client';

import { useState } from 'react';
import { BookOpen, TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { MUTED, SURFACE } from '@/features/call-review/ui';
import { cn } from '@/lib/utils';
import { useTabData } from './api';
import type { CourseRowOut, CoursesOut } from './types';
import {
  AXIS, COLOR, CURSOR, Card, ChartBox, ChartTip, Delta, Empty, GRID, Loaded, LowSample, Missing, Progress, SELECT, SeriesLegend, SortTable,
  clean, fmt, fmtPct, sampleNote, score, title, useHub, useMotion, useSeries, type Column, type Series,
} from './ui';

const COLS: Column<CourseRowOut>[] = [
  {
    key: 'title',
    label: 'Course',
    sort: (r) => title(r.title),
    render: (r) => (
      <span className="flex min-w-[180px] flex-wrap items-center gap-2 font-medium">
        {title(r.title)} <LowSample of={r} noun="enrollment" />
      </span>
    ),
  },
  { key: 'assigned', label: 'Assigned', sort: (r) => r.assigned_count, render: (r) => r.assigned_count },
  { key: 'done', label: 'Completed', sort: (r) => r.completion_pct, render: (r) => (r.completion_pct == null ? <Missing>No data</Missing> : <Progress value={r.completion_pct} />) },
  { key: 'first', label: 'First try pass', sort: (r) => r.first_try_pass_pct, className: 'whitespace-nowrap', render: (r) => (r.first_try_pass_pct == null ? <Missing>No attempts</Missing> : fmtPct(r.first_try_pass_pct)) },
  { key: 'retries', label: 'Avg retries', sort: (r) => r.avg_retries, className: 'whitespace-nowrap', render: (r) => (r.avg_retries == null ? <Missing>No attempts</Missing> : fmt(r.avg_retries)) },
  { key: 'out', label: 'Tested out', sort: (r) => r.test_out_count, render: (r) => r.test_out_count || <Missing>None</Missing> },
  { key: 'pre', label: 'Before', sort: (r) => r.pre_course_call_score, render: (r) => score(r.pre_course_call_score, 'No calls') },
  { key: 'post', label: 'After', sort: (r) => r.post_course_call_score, render: (r) => score(r.post_course_call_score, 'No calls') },
  { key: 'lift', label: 'Lift', sort: (r) => r.lift_pts, className: 'whitespace-nowrap', render: (r) => (r.lift_pts == null ? <Missing>Not yet</Missing> : <Delta value={r.lift_pts} unit=" pts" />) },
];

const STEPS: Series[] = [
  { key: 'assigned', label: 'Assigned', color: COLOR.muted },
  { key: 'started', label: 'Started', color: COLOR.practice },
  { key: 'completed', label: 'Completed', color: COLOR.money },
  { key: 'retries', label: 'Retries', color: COLOR.warn },
];

const clip = (s: string, n = 16) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function HatchFunnel({ d }: { d: CoursesOut }) {
  const motion = useMotion();
  const vis = useSeries();
  const [id, setId] = useState<string | null>(null);
  const course = d.hatch_funnel.find((c) => c.course_id === id) ?? d.hatch_funnel[0];
  const rows = course?.steps.map((s) => ({ ...s, module: clean(s.module) })) ?? [];
  return (
    <Card
      title="Hatch module funnel"
      info="How many reps started and finished each module, and how often they had to retry an assessment."
      actions={
        d.hatch_funnel.length > 1 ? (
          <select aria-label="Course" className={SELECT} value={course.course_id} onChange={(e) => setId(e.target.value)}>
            {d.hatch_funnel.map((c) => (
              <option key={c.course_id} value={c.course_id}>
                {title(c.title)}
              </option>
            ))}
          </select>
        ) : course ? (
          <span className={cn('text-[13px]', MUTED)}>{title(course.title)}</span>
        ) : null
      }
    >
      {!rows.length ? (
        <Empty icon={BookOpen} title="No modules to show" text="Modules appear once a course with content is assigned." action="courses" />
      ) : (
        <>
          <div className="px-3 pb-2">
            <SeriesLegend series={STEPS} state={vis} />
          </div>
          <ChartBox height={Math.max(220, rows.length * 56 + 32)} label="Completion and retries by module">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} layout="vertical" barGap={1} margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--line2)" horizontal={false} />
                <XAxis type="number" allowDecimals={false} {...AXIS} />
                <YAxis type="category" dataKey="module" width={130} interval={0} tickFormatter={(s: string) => clip(s, 20)} {...AXIS} />
                <Tooltip cursor={CURSOR} content={<ChartTip heading={(l, r) => `${r.step}. ${l}`} />} />
                {STEPS.map((s) => (
                  <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[0, 3, 3, 0]} maxBarSize={10} hide={vis.off(s.key)} {...motion} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </ChartBox>
        </>
      )}
    </Card>
  );
}

const LIFT: Series[] = [
  { key: 'pre_course_call_score', label: 'Before course', color: COLOR.muted },
  { key: 'post_course_call_score', label: 'After course', color: COLOR.calls },
];

function Lift({ d }: { d: CoursesOut }) {
  const motion = useMotion();
  const vis = useSeries();
  const rows = d.courses.filter((c) => c.lift_pts != null).map((c) => ({ ...c, name: title(c.title) }));
  return (
    <Card
      title="Live call lift"
      info="Average real call score in the 30 days before starting a course and the 30 days after finishing, for reps with calls on both sides."
      actions={rows.length ? <SeriesLegend series={LIFT} state={vis} /> : null}
    >
      {!rows.length ? (
        <Empty icon={TrendingUp} title="No lift measured yet" text="Lift needs a finished course with analyzed calls both before and after it." action="calls" />
      ) : (
        <ChartBox height={300} label="Call scores before and after each course">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="name" tickFormatter={(s: string) => clip(s)} {...AXIS} />
              <YAxis domain={[0, 100]} width={36} {...AXIS} />
              <Tooltip cursor={CURSOR} content={<ChartTip foot={(r) => sampleNote(r.lift_sample_size, 'call')} />} />
              {LIFT.map((s) => (
                <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={36} hide={vis.off(s.key)} {...motion} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </ChartBox>
      )}
    </Card>
  );
}

export function CoursesHatchTab() {
  const { view } = useHub();
  const query = useTabData('courses', view.filters);
  return (
    <Loaded query={query}>
      {(d) =>
        d.courses.length ? (
          <>
            <Card title="Course health" info="Courses in progress or finished during this range. Retries and first try passes cover quizzes, milestone calls, and module roleplays.">
              <SortTable rows={d.courses} columns={COLS} rowKey={(r) => r.course_id} />
            </Card>
            <div className="grid gap-4 xl:grid-cols-2">
              <HatchFunnel d={d} />
              <Lift d={d} />
            </div>
          </>
        ) : (
          <div className={cn(SURFACE, 'pt-6')}>
            <Empty icon={BookOpen} title="No active courses in this range" text="Course health appears once reps are enrolled." action="courses" />
          </div>
        )
      }
    </Loaded>
  );
}
