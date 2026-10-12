'use client';

import { useMemo, type ReactNode } from 'react';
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
import { CalendarDays, PieChart, TrendingUp } from 'lucide-react';
import { scoreMarkColor } from '@/components/analytics/analyticsAccent';
import { ForecastOutlookChart } from '@/components/analytics/ForecastOutlookChart';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { projectSeries } from '@/lib/analytics/forecastSeries';
import { wording } from '@/lib/wording/wording';
import { cn } from '@/lib/utils';
import { RepAnalyticsCardHeader, scoreTextTone } from './RepAnalyticsCards';
import { scoreBands, weekdaySegments, type RepSeriesPoint, type RepSkillPoint } from './repKpiPanels';
import { REP_ANALYTICS_CARD_PAD, REP_ANALYTICS_CARD_SURFACE } from './repAnalyticsUi';

const copy = wording.rep.screens.analytics;

function ChartCard({
  icon,
  iconShell,
  title,
  subtitle,
  children,
}: {
  icon: typeof CalendarDays;
  iconShell: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <section className={cn(REP_ANALYTICS_CARD_SURFACE, 'flex min-w-0 flex-col overflow-hidden', REP_ANALYTICS_CARD_PAD)}>
      <RepAnalyticsCardHeader icon={icon} iconShell={iconShell} title={title} subtitle={subtitle} />
      {children}
    </section>
  );
}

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

export function RepAnalyticsChartBoard({
  volume,
  scores,
  skills,
  sessions,
  charts = ['pace', 'rhythm', 'skills', 'weekdays'],
}: {
  volume: RepSeriesPoint[];
  scores: RepSeriesPoint[];
  skills: RepSkillPoint[];
  sessions: { timeMs: number | null; score: number | null }[];
  charts?: Array<'pace' | 'rhythm' | 'skills' | 'weekdays'>;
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
  return (
    <section aria-label="Practice charts" className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {shown.has('pace') ? (
      <ChartCard
        icon={TrendingUp}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title={copy.pace}
        subtitle="Solid line is what you already scored. Dashed line continues that pace."
      >
        <ForecastOutlookChart points={outlook} height={240} accent="var(--blue)" forecast="color-mix(in oklab, var(--blue) 55%, white)" />
      </ChartCard>
      ) : null}

      {shown.has('rhythm') ? (
      <ChartCard
        icon={CalendarDays}
        iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
        title="Practice rhythm"
        subtitle="Each bar is a slice of the range. Blue means you practiced."
      >
        {volume.every((point) => point.value === 0) ? (
          <p className="px-2 py-10 text-center text-sn-sm text-[color:var(--t2)]">No sessions in this range yet.</p>
        ) : (
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={volume} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} minTickGap={18} />
                <YAxis allowDecimals={false} width={28} tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
                <Tooltip content={<Tip />} cursor={{ fill: 'color-mix(in oklab, var(--t1) 6%, transparent)' }} />
                <Bar dataKey="value" radius={[5, 5, 0, 0]} maxBarSize={28}>
                  {volume.map((point) => (
                    <Cell key={point.label + point.value} fill={point.value > 0 ? 'var(--blue)' : 'var(--line2)'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>
      ) : null}

      {shown.has('skills') ? (
      <ChartCard
        icon={PieChart}
        iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
        title={copy.skills}
        subtitle="Blue is 65 or higher. Orange is the skill to prep before the next call."
      >
        {skills.length === 0 ? (
          <p className="px-2 py-10 text-center text-sn-sm text-[color:var(--t2)]">No skill scores in this range yet.</p>
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={skills} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 0 }}>
                <CartesianGrid stroke="var(--line2)" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="label" width={92} tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
                <Tooltip content={<Tip />} />
                <Bar dataKey="score" radius={[0, 6, 6, 0]} maxBarSize={14}>
                  {skills.map((skill) => (
                    <Cell key={skill.label} fill={scoreMarkColor(skill.score)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>
      ) : null}

      {shown.has('weekdays') ? (
      <ChartCard
        icon={CalendarDays}
        iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
        title={copy.weekdays}
        subtitle="Same blue as practice rhythm. The number under each day is the average score."
      >
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={days} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} width={28} tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
              <Tooltip content={<Tip />} />
              <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={32}>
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
      </ChartCard>
      ) : null}
    </section>
  );
}
