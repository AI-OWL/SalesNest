'use client';

import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Clock, Mic, Users } from 'lucide-react';
import { ChartCard } from '@/components/analytics/ui/ChartCard';
import { A_META } from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { hatchLearnModuleHref } from '@/lib/hatch/hatchLearnModuleHref';
import { cn } from '@/lib/utils';
import { RepAnalyticsCardHeader, RepScoreBar, scoreTextTone } from './RepAnalyticsCards';
import {
  dayLabel,
  formatClock,
  latestCallCaption,
  practiceGaps,
  slowerAheadLabel,
  vsMedianCopy,
  READY_MARK,
  type ModuleFinished,
  type PracticeCallPoint,
  type TimeDay,
} from './courseInsightsRules';
import { REP_ANALYTICS_CARD_PAD, REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_PRIMARY_BTN_CLASS } from './repAnalyticsUi';

const MIX = [
  { key: 'reading', label: 'Reading', fill: 'var(--blue)' },
  { key: 'quiz', label: 'Quiz', fill: 'color-mix(in oklab, var(--blue) 50%, white)' },
  { key: 'voice', label: 'Voice', fill: 'var(--g)' },
  { key: 'practice', label: 'Practice', fill: 'var(--t2)' },
] as const;

type CohortBand = {
  you: number | null;
  median: number | null;
  p75: number | null;
};

export type CourseInsights = {
  enrollment_id: string | null;
  course_id: string | null;
  tiles?: {
    time_learning: {
      seconds: number;
      days_active: number;
      days_in_range: number;
      from_events?: boolean;
    } | null;
  };
  time_by_day: TimeDay[] | null;
  time_by_module: Array<{
    module_id: string;
    title: string;
    you_seconds: number;
    avg_seconds: number | null;
  }> | null;
  practice_calls: PracticeCallPoint[];
  module_finished: ModuleFinished[];
  slowdown: {
    module_id: string;
    title: string;
    lessons: Array<{ id: string; title: string; minutes: number; remaining: boolean }>;
  } | null;
  voice_checks: Array<{
    module_id: string;
    title: string;
    score: number;
    session_id?: string | null;
    points_short: number;
  }>;
  journey: Array<{ at: string; kind: string; label: string }>;
  cohort?: {
    size: number;
    modules_done: CohortBand | null;
    time_learning: CohortBand | null;
    best_voice: CohortBand | null;
    quiz_average: CohortBand | null;
  } | null;
  facts: {
    reading_share: number | null;
    weak_voice: { title: string; score: number; module_id?: string } | null;
    days_active: number;
    days_in_range: number;
  };
};

function minLabel(seconds: number): string {
  const m = Math.round(seconds / 60);
  return `${m} min`;
}

function EmptyNote({ text }: { text: string }) {
  return <p className={cn('py-8 text-center text-sn-sm leading-relaxed', A_META)}>{text}</p>;
}

function MixTip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-lg">
      <p className="text-sn-xs font-semibold text-[color:var(--t2)]">{label}</p>
      {payload.map((item) => (
        <p key={item.name} className="mt-0.5 text-sn-xs tabular-nums text-[color:var(--t1)]">
          {item.name}: {item.value} min
        </p>
      ))}
    </div>
  );
}

function CohortMeter({
  label,
  band,
  format,
}: {
  label: string;
  band: CohortBand | null | undefined;
  format: (n: number) => string;
}) {
  if (!band || band.median == null) return null;
  const you = band.you;
  const max = Math.max(you ?? 0, band.median, band.p75 ?? 0, 1);
  const copy = vsMedianCopy(you, band.median);
  return (
    <li className="border-t border-[color:var(--line2)] py-3 first:border-t-0 first:pt-1">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sn-sm font-medium text-[color:var(--t1)]">{label}</p>
        <p className="text-sn-sm font-bold tabular-nums text-[color:var(--t1)]">
          {you == null ? 'None' : format(you)}
        </p>
      </div>
      <div className="relative mt-2 h-1.5 rounded-full bg-[color:var(--s4)]">
        {you != null ? (
          <div
            className="h-full rounded-full bg-[color:var(--blue)]"
            style={{ width: `${Math.round((you / max) * 100)}%` }}
          />
        ) : null}
        <span
          className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color:var(--t2)]"
          style={{ left: `${Math.round((band.median / max) * 100)}%` }}
          title={`Median ${format(band.median)}`}
        />
        {band.p75 != null ? (
          <span
            className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color:var(--t1)]"
            style={{ left: `${Math.round((band.p75 / max) * 100)}%` }}
            title={`Top quarter ${format(band.p75)}`}
          />
        ) : null}
      </div>
      <p className={cn('mt-1.5', A_META)}>
        Median {format(band.median)}
        {band.p75 != null ? ` · Top quarter ${format(band.p75)}` : ''}
        {copy ? ` · ${copy}` : ''}
      </p>
    </li>
  );
}

export function RepCourseInsightPanels({
  insights,
  courseId,
  enrollmentId,
}: {
  insights: CourseInsights | null | undefined;
  courseId?: string | null;
  enrollmentId?: string | null;
}) {
  const href = (moduleId?: string) =>
    moduleId ? hatchLearnModuleHref(moduleId, { courseId, enrollmentId }) : '/hatch/learn';
  const pack = insights ?? {
    enrollment_id: null,
    course_id: null,
    tiles: { time_learning: null },
    time_by_day: null,
    time_by_module: null,
    practice_calls: [],
    module_finished: [],
    slowdown: null,
    voice_checks: [],
    journey: [],
    cohort: null,
    facts: { reading_share: null, weak_voice: null, days_active: 0, days_in_range: 0 },
  };

  const days = (pack.time_by_day ?? []).map((d) => ({
    ...d,
    label: dayLabel(d.date),
    reading: Math.round(d.reading / 60),
    quiz: Math.round(d.quiz / 60),
    voice: Math.round(d.voice / 60),
    practice: Math.round(d.practice / 60),
  }));
  const mixTotal = days.reduce((n, d) => n + d.reading + d.quiz + d.voice + d.practice, 0);
  const time = pack.tiles?.time_learning ?? null;

  const modules = pack.time_by_module ?? [];
  const calls = pack.practice_calls ?? [];
  const finished = pack.module_finished ?? [];
  const gaps = practiceGaps(calls, finished);
  const callCaption = latestCallCaption(calls);

  const callChart = calls.map((c) => ({
    t: Date.parse(c.at),
    score: c.score,
    label: dayLabel(c.at),
  }));

  const slow = pack.slowdown;
  const lessonRows =
    slow?.lessons.map((lesson, i) => ({
      ...lesson,
      n: i + 1,
      label: String(i + 1),
    })) ?? [];
  const avgLesson =
    lessonRows.filter((l) => l.minutes > 0).reduce((s, l) => s + l.minutes, 0) /
    Math.max(1, lessonRows.filter((l) => l.minutes > 0).length);
  const outlier = lessonRows.reduce<(typeof lessonRows)[0] | null>((best, row) => {
    if (row.minutes <= 0) return best;
    if (!best || row.minutes > best.minutes) return row;
    return best;
  }, null);

  const checks = pack.voice_checks ?? [];
  const cohort = pack.cohort;
  const hasSlow = Boolean(slow && lessonRows.some((l) => l.minutes > 0));
  const hasCohort = Boolean(cohort && cohort.size >= 2);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard
            title="Learning time"
            info="Minutes in this range, from time spent in Hatch lessons, quizzes, voice checks, and practice."
          >
            {mixTotal > 0 || (time?.seconds ?? 0) > 0 ? (
              <>
            <div className="mb-3 flex flex-wrap items-end gap-x-6 gap-y-1">
              <p className="text-sn-2xl font-bold tabular-nums text-[color:var(--t1)]">
                {formatClock(time?.seconds ?? mixTotal * 60)}
              </p>
              {time?.from_events && time.days_active > 0 ? (
                <p className={A_META}>
                  {time.days_active} {time.days_active === 1 ? 'day' : 'days'} with tracked time
                </p>
              ) : !time?.from_events && time?.seconds ? (
                <p className={A_META}>From lesson timers. Sit in a lesson to split by activity.</p>
              ) : null}
            </div>
            {mixTotal > 0 ? (
              <>
                <div className="h-[180px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={days} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--t2)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                      <YAxis allowDecimals={false} width={28} tick={{ fontSize: 10, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
                      <Tooltip content={<MixTip />} />
                      {MIX.map((m) => (
                        <Bar key={m.key} dataKey={m.key} name={m.label} stackId="t" fill={m.fill} maxBarSize={18} />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-3 flex flex-wrap gap-3">
                  {MIX.map((m) => (
                    <li key={m.key} className="flex items-center gap-1.5 text-sn-xs text-[color:var(--t2)]">
                      <span className="size-1.5 rounded-full" style={{ background: m.fill }} aria-hidden />
                      {m.label}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
              </>
            ) : (
              <EmptyNote text="Open a lesson to start the clock." />
            )}
          </ChartCard>

          <article className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD)}>
            <RepAnalyticsCardHeader
              icon={Clock}
              iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
              title="Time by module"
              info="Your minutes on each module. Comparison to other learners appears only when at least three people have time on that module."
            />
            {modules.length ? (
            <ul className="mt-2">
              {modules.map((row) => {
                const max = Math.max(row.you_seconds, row.avg_seconds ?? 0, 1);
                const compare = slowerAheadLabel(row.you_seconds, row.avg_seconds);
                return (
                  <li key={row.module_id} className="border-t border-[color:var(--line2)] py-3 first:border-t-0 first:pt-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="min-w-0 truncate text-sn-sm font-medium text-[color:var(--t1)]">{row.title}</p>
                      <p className="shrink-0 text-sn-xs tabular-nums text-[color:var(--t2)]">{minLabel(row.you_seconds)}</p>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[color:var(--s4)]">
                      <div
                        className="h-full rounded-full bg-[color:var(--blue)]"
                        style={{ width: `${Math.round((row.you_seconds / max) * 100)}%` }}
                      />
                    </div>
                    {compare ? <p className={cn('mt-1.5', A_META)}>{compare}</p> : null}
                  </li>
                );
              })}
            </ul>
            ) : (
              <EmptyNote text="Time per module shows after you study." />
            )}
          </article>

          <ChartCard
            title="Is training showing up in your calls?"
            info="Each dot is a scored practice call. Green ticks mark when you finished a module."
          >
            {callChart.length ? (
              <>
                <div className="h-[200px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={callChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} width={28} tick={{ fontSize: 10, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0]?.payload as { label?: string; score?: number };
                          return (
                            <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-lg">
                              <p className="text-sn-xs text-[color:var(--t2)]">{row.label}</p>
                              <p className="text-sn-sm font-bold tabular-nums">{row.score}</p>
                            </div>
                          );
                        }}
                      />
                      {finished.map((m) => (
                        <ReferenceLine
                          key={m.module_id + m.at}
                          x={dayLabel(m.at)}
                          stroke="var(--line2)"
                          strokeDasharray="4 4"
                        />
                      ))}
                      <Line type="monotone" dataKey="score" stroke="var(--blue)" dot={false} strokeWidth={1.5} />
                      <Scatter dataKey="score" fill="var(--blue)" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <p className={cn('mt-3', A_META)}>
                  {callCaption}
                  {gaps[0] ? ` A gap of ${gaps[0].weeks} weeks sits between some calls.` : ''}
                </p>
              </>
            ) : (
              <EmptyNote text="Finish a practice call to see it here." />
            )}
          </ChartCard>

          <article className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD)}>
            <RepAnalyticsCardHeader
              icon={Users}
              iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
              title="You vs your cohort"
              info="People in your org assigned this course. Grey mark is the median. Dark mark is the top quarter when four or more people are enrolled."
            />
            {hasCohort && cohort ? (
            <ul>
              <CohortMeter label="Modules done" band={cohort.modules_done} format={(n) => String(n)} />
              <CohortMeter
                label="Time learning"
                band={cohort.time_learning}
                format={(n) => formatClock(n)}
              />
              <CohortMeter label="Best voice check" band={cohort.best_voice} format={(n) => String(n)} />
              <CohortMeter
                label="Quiz average"
                band={cohort.quiz_average}
                format={(n) => String(n)}
              />
            </ul>
            ) : (
              <EmptyNote text="This fills when a teammate is on the same course." />
            )}
          </article>

          <ChartCard
            title="Where you slow down"
            info={`Minutes per lesson in ${slow?.title ?? 'the current module'}.`}
          >
            {hasSlow ? (
              <>
            <div className="h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={lessonRows} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} width={28} tick={{ fontSize: 10, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const row = payload[0]?.payload as { title?: string; minutes?: number };
                      return (
                        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-lg">
                          <p className="text-sn-xs text-[color:var(--t2)]">{row.title}</p>
                          <p className="text-sn-sm font-bold tabular-nums">{row.minutes} min</p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="minutes" maxBarSize={16} radius={[4, 4, 0, 0]}>
                    {lessonRows.map((row) => (
                      <Cell
                        key={row.id}
                        fill={outlier && row.id === outlier.id && row.minutes > avgLesson * 2 ? 'var(--a)' : 'var(--blue)'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            {outlier && outlier.minutes > avgLesson * 2 ? (
              <p className="mt-3 rounded-lg bg-[color:var(--s2)] px-3 py-2 text-sn-xs leading-relaxed text-[color:var(--t2)]">
                Lesson {outlier.n} took {outlier.minutes} min, about {Math.round((outlier.minutes / Math.max(0.1, avgLesson)) * 10) / 10} times your average. A second read before the quiz can help.
              </p>
            ) : (
              <Link href={href(slow?.module_id)} className="mt-3 inline-flex text-sn-xs font-semibold text-[color:var(--blue)] hover:underline">
                Open {slow?.title}
              </Link>
            )}
              </>
            ) : (
              <EmptyNote text="Lesson time shows as you read." />
            )}
          </ChartCard>

          <article className={cn(REP_ANALYTICS_CARD_SURFACE, REP_ANALYTICS_CARD_PAD)}>
            <RepAnalyticsCardHeader
              icon={Mic}
              iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
              title="Voice checks"
              info={`Pass mark is ${READY_MARK}. Open a module to retry, or open the call if a session is saved.`}
            />
            {checks.length ? (
            <ul className="mt-2 space-y-4">
              {checks.map((row) => (
                <li key={row.module_id}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="min-w-0 truncate text-sn-sm font-medium text-[color:var(--t1)]">{row.title}</p>
                    <p className={cn('shrink-0 text-sn-sm font-bold tabular-nums', scoreTextTone(row.score))}>
                      {row.score}
                      {row.points_short > 0 ? (
                        <span className="ml-1 font-medium text-[color:var(--t3)]">{row.points_short} short</span>
                      ) : null}
                    </p>
                  </div>
                  <RepScoreBar score={row.score} className="mt-2" />
                  <div className="mt-2 flex flex-wrap gap-3">
                    <Link href={href(row.module_id)} className={cn(REP_ANALYTICS_PRIMARY_BTN_CLASS, 'h-8 px-3')}>
                      Retry
                    </Link>
                    {row.session_id ? (
                      <Link
                        href={`/hatch/learn/training/${encodeURIComponent(row.session_id)}/transcript`}
                        className="inline-flex h-8 items-center text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
                      >
                        See the call
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            ) : (
              <EmptyNote text="Complete a voice check to see your score." />
            )}
          </article>
      </div>
    </div>
  );
}
