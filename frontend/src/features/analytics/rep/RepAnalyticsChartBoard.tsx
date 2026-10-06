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
import { CalendarDays, PieChart, Sparkles } from 'lucide-react';
import { analyticsAccentPanel, scoreBandColor, segmentColor } from '@/components/analytics/analyticsAccent';
import { ForecastOutlookChart } from '@/components/analytics/ForecastOutlookChart';
import { projectSeries } from '@/lib/analytics/forecastSeries';
import { wording } from '@/lib/wording/wording';
import { cn } from '@/lib/utils';
import { scoreBands, weekdaySegments, type RepSeriesPoint, type RepSkillPoint } from './repKpiPanels';

const copy = wording.rep.screens.analytics;

function ChartCard({
  accent,
  icon,
  title,
  subtitle,
  children,
}: {
  accent: 'sky' | 'violet' | 'emerald' | 'amber';
  icon: typeof CalendarDays;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const Icon = icon;
  return (
    <section className={cn('flex min-w-0 flex-col overflow-hidden rounded-[12px] px-5 pb-4 pt-5 sm:px-6', analyticsAccentPanel(accent))}>
      <div className="mb-3 flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s1)] text-[color:var(--t1)] ring-1 ring-[color:var(--line2)]">
          <Icon className="size-[18px]" aria-hidden />
        </div>
        <div className="min-w-0">
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">{title}</h2>
          <p className="mt-1 text-sn-xs leading-relaxed text-[color:var(--t2)]">{subtitle}</p>
        </div>
      </div>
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
        <p className="text-sn-sm font-bold text-[color:var(--t1)]">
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
}: {
  volume: RepSeriesPoint[];
  scores: RepSeriesPoint[];
  skills: RepSkillPoint[];
  sessions: { timeMs: number | null; score: number | null }[];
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
  const volumeMax = Math.max(...volume.map((point) => point.value), 1);

  return (
    <section aria-label="Practice charts" className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <ChartCard
        accent="violet"
        icon={Sparkles}
        title={copy.pace}
        subtitle="Solid line is what you already scored. Dashed line continues that pace. The shaded band is the recent range."
      >
        <ForecastOutlookChart points={outlook} height={240} />
      </ChartCard>

      <ChartCard
        accent="sky"
        icon={CalendarDays}
        title="Practice rhythm"
        subtitle="Each bar is a slice of the range. Taller, greener bars are the busier stretches."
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
                <Tooltip content={<Tip />} cursor={{ fill: 'color-mix(in oklab, var(--blue) 8%, transparent)' }} />
                <Bar dataKey="value" radius={[5, 5, 0, 0]} maxBarSize={28}>
                  {volume.map((point) => (
                    <Cell
                      key={point.label + point.value}
                      fill={point.value / volumeMax >= 0.66 ? 'var(--g)' : point.value > 0 ? 'var(--blue)' : 'var(--line2)'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>

      <ChartCard
        accent="emerald"
        icon={PieChart}
        title={copy.skills}
        subtitle="Each skill is its own color. The shortest bar is the one to prep before the next call."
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
                  {skills.map((skill, index) => (
                    <Cell key={skill.label} fill={segmentColor(index)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartCard>

      <ChartCard
        accent="amber"
        icon={CalendarDays}
        title={copy.weekdays}
        subtitle="Which days you showed up, and the average score on those days."
      >
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={days} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--line2)" strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} width={28} tick={{ fontSize: 11, fill: 'var(--t2)' }} axisLine={false} tickLine={false} />
              <Tooltip content={<Tip />} />
              <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={32}>
                {days.map((day, index) => (
                  <Cell key={day.label} fill={segmentColor(index)} />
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
                <p className="mt-1 text-sn-base font-semibold tabular-nums" style={{ color: scoreBandColor(band.label) }}>
                  {band.count}
                </p>
              </div>
            ))}
          </div>
        ) : null}
      </ChartCard>
    </section>
  );
}
