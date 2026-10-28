'use client';

import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { scoreMarkColor } from '@/components/analytics/analyticsAccent';
import { ForecastOutlookChart } from '@/components/analytics/ForecastOutlookChart';
import { projectSeries } from '@/lib/analytics/forecastSeries';
import { wording } from '@/lib/wording/wording';
import { cn } from '@/lib/utils';
import { ChartCard } from '@/components/analytics/ui/ChartCard';
import { Reveal } from '@/components/analytics/ui/Reveal';
import { staggerDelay, TIMELINE } from '@/components/analytics/ui/motion';
import { useChartMotion } from '@/components/analytics/ui/chartMotion';
import { scoreTextTone } from './RepAnalyticsCards';
import { scoreBands, weekdaySegments, type RepSeriesPoint, type RepSkillPoint } from './repKpiPanels';

const copy = wording.rep.screens.analytics;

function Tip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: { label: string; count?: number; avg?: number | null; score?: number; value?: number } }[];
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  const amount = row.count ?? row.score ?? row.value;
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-lg">
      <p className="text-sn-xs font-semibold text-[color:var(--t2)]">{row.label}</p>
      {amount != null ? (
        <p className={cn('text-sn-sm font-bold tabular-nums', row.score != null ? scoreTextTone(row.score) : row.avg != null ? scoreTextTone(row.avg) : 'text-emerald-600 dark:text-emerald-400')}>
          {row.score != null ? `${row.score}/100` : row.count != null ? `${row.count} call${row.count === 1 ? '' : 's'}` : amount}
          {row.avg != null ? ` · avg ${row.avg}` : ''}
        </p>
      ) : null}
    </div>
  );
}

function SkillsChart({ skills, cardDelaySeconds }: { skills: RepSkillPoint[]; cardDelaySeconds: number }) {
  const chartMotion = useChartMotion(cardDelaySeconds);
  if (skills.length === 0) {
    return <p className="px-2 py-10 text-center text-sn-sm text-[color:var(--t2)]">No skill scores in this range yet.</p>;
  }
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={skills} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 0 }}>
          <CartesianGrid stroke="var(--line2)" horizontal={false} />
          <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="label" width={92} tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
          <Tooltip content={<Tip />} />
          <Bar
            dataKey="score"
            radius={[0, 6, 6, 0]}
            maxBarSize={14}
            isAnimationActive={chartMotion.isAnimationActive}
            animationDuration={chartMotion.animationDuration}
            animationEasing={chartMotion.animationEasing}
            animationBegin={chartMotion.animationBegin}
          >
            {skills.map((skill) => (
              <Cell key={skill.label} fill={scoreMarkColor(skill.score)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function WeekdaysChart({
  days,
  bands,
  cardDelaySeconds,
}: {
  days: ReturnType<typeof weekdaySegments>;
  bands: ReturnType<typeof scoreBands>;
  cardDelaySeconds: number;
}) {
  const chartMotion = useChartMotion(cardDelaySeconds);
  return (
    <>
      <div className="h-[240px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} width={28} tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
            <Tooltip content={<Tip />} />
            <Bar
              dataKey="count"
              radius={[5, 5, 0, 0]}
              maxBarSize={32}
              isAnimationActive={chartMotion.isAnimationActive}
              animationDuration={chartMotion.animationDuration}
              animationEasing={chartMotion.animationEasing}
              animationBegin={chartMotion.animationBegin}
            >
              {days.map((day) => (
                <Cell key={day.label} fill={day.count > 0 ? 'var(--blue)' : 'var(--line2)'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      {bands.some((band) => band.count > 0) ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {bands.map((band) => (
            <div
              key={band.label}
              className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2"
            >
              <p className="text-sn-xs text-[color:var(--t2)]">{band.label}</p>
              <p
                className="mt-1 text-sn-base font-semibold tabular-nums"
                style={{ color: band.label.startsWith('Under') || band.label.startsWith('50') ? 'var(--a)' : 'var(--g)' }}
              >
                {band.count}
              </p>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}

function RhythmChart({
  volume,
  cardDelaySeconds,
}: {
  volume: RepSeriesPoint[];
  cardDelaySeconds: number;
}) {
  const chartMotion = useChartMotion(cardDelaySeconds);
  if (volume.every((point) => point.value === 0)) {
    return <p className="px-2 py-10 text-center text-sn-sm text-[color:var(--t2)]">No sessions in this range yet.</p>;
  }
  return (
    <div className="h-[240px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={volume} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} minTickGap={18} />
          <YAxis allowDecimals={false} width={28} tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
          <Tooltip content={<Tip />} cursor={{ fill: 'color-mix(in oklab, var(--t1) 6%, transparent)' }} />
          <Bar
            dataKey="value"
            radius={[5, 5, 0, 0]}
            maxBarSize={28}
            isAnimationActive={chartMotion.isAnimationActive}
            animationDuration={chartMotion.animationDuration}
            animationEasing={chartMotion.animationEasing}
            animationBegin={chartMotion.animationBegin}
          >
            {volume.map((point) => (
              <Cell key={point.label + point.value} fill={point.value > 0 ? 'var(--blue)' : 'var(--line2)'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RepAnalyticsChartBoard({
  volume,
  scores,
  skills,
  sessions,
  charts = ['pace', 'rhythm', 'skills', 'weekdays'],
  baseDelaySeconds = TIMELINE.chartsRow2Start,
  paceSubtitle = 'Solid line is what you already scored. Dashed line continues that pace.',
}: {
  volume: RepSeriesPoint[];
  scores: RepSeriesPoint[];
  skills: RepSkillPoint[];
  sessions: { timeMs: number | null; score: number | null }[];
  charts?: Array<'pace' | 'rhythm' | 'skills' | 'weekdays'>;
  baseDelaySeconds?: number;
  paceSubtitle?: string;
}) {
  const outlook = useMemo(
    () =>
      projectSeries(
        scores.slice(-12).map((point) => point.value),
        { horizon: 3, clamp: [0, 100], labels: scores.slice(-12).map((point) => point.label) },
      ),
    [scores],
  );
  const days = useMemo(() => weekdaySegments(sessions), [sessions]);
  const bands = useMemo(
    () => scoreBands(sessions.map((row) => row.score).filter((score): score is number => score != null)),
    [sessions],
  );
  const shown = new Set(charts);

  const chartOrder = (['pace', 'rhythm', 'skills', 'weekdays'] as const).filter((key) => shown.has(key));

  return (
    <section aria-label="Practice charts" className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {chartOrder.map((key, index) => {
        const delay = staggerDelay(baseDelaySeconds, index, TIMELINE.chartsRow2Stagger);
        if (key === 'pace') {
          return (
            <Reveal key={key} delay={delay}>
              <ChartCard
                title={copy.pace}
                subtitle={paceSubtitle}
              >
                <ForecastOutlookChart points={outlook} height={240} accent="var(--blue)" forecast="color-mix(in oklab, var(--blue) 55%, white)" />
              </ChartCard>
            </Reveal>
          );
        }
        if (key === 'rhythm') {
          return (
            <Reveal key={key} delay={delay}>
              <ChartCard
                title="Practice rhythm"
                subtitle="Each bar is a slice of the range. Blue means you practiced."
              >
                <RhythmChart volume={volume} cardDelaySeconds={delay} />
              </ChartCard>
            </Reveal>
          );
        }
        if (key === 'skills') {
          return (
            <Reveal key={key} delay={delay}>
              <ChartCard
                title={copy.skills}
                subtitle="Blue is 65 or higher. Orange is the skill to prep before the next call."
              >
                <SkillsChart skills={skills} cardDelaySeconds={delay} />
              </ChartCard>
            </Reveal>
          );
        }
        return (
          <Reveal key={key} delay={delay}>
            <ChartCard
              title={copy.weekdays}
              subtitle="Same blue as practice rhythm. The number under each day is the average score."
            >
              <WeekdaysChart days={days} bands={bands} cardDelaySeconds={delay} />
            </ChartCard>
          </Reveal>
        );
      })}
    </section>
  );
}
