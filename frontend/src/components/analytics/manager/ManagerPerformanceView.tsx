'use client';

import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  BarChart2,
  BookOpen,
  Clock,
  LineChart as LineChartIcon,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  A_FOCUS,
  A_META,
  AllClearNote,
  AnalyticsCard,
  CardHeading,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  CHART_H,
  ChartTooltip,
  EmptyPanel,
  ProgressBar,
  scoreToneClass,
  scoreToneSvg,
  ToneChip,
  ViewMotion,
} from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { HatchRepProgressRow, HatchTeamHeatmapCell } from '@/features/hatch-admin/api';
import { buildManagerBrief } from '@/lib/analytics/buildManagerBrief';
import { cn } from '@/lib/utils';

type Props = {
  reps: HatchRepProgressRow[];
  heatmap: HatchTeamHeatmapCell[];
  completion: { date: string; completion_pct: number }[];
  onOpenRep: (userId: string) => void;
};

export function ManagerPerformanceView({ reps, heatmap, completion, onOpenRep }: Props) {
  const brief = useMemo(() => buildManagerBrief(reps, heatmap), [reps, heatmap]);

  const trend = useMemo(
    () =>
      completion.map((row) => ({
        label: String(row.date).slice(5),
        completion: Math.round(row.completion_pct),
      })),
    [completion],
  );

  const skillBars = useMemo(() => {
    const leak = brief.skillLeak;
    if (!leak) return [];
    if (leak.strongest.name === leak.weakest.name && !leak.ok) {
      return [{ name: leak.strongest.name, score: leak.strongest.score }];
    }
    const rows = [
      { name: leak.strongest.name, score: leak.strongest.score },
      ...(leak.ok ? [{ name: leak.ok.name, score: leak.ok.score }] : []),
      { name: leak.weakest.name, score: leak.weakest.score },
    ];
    const seen = new Map<string, number>();
    for (const bar of rows) {
      seen.set(bar.name, bar.score);
    }
    return [...seen.entries()].map(([name, score]) => ({ name, score }));
  }, [brief.skillLeak]);

  const qualityRows = useMemo(() => {
    return [...reps]
      .filter((r) => (r.avg_score ?? 0) > 0)
      .sort((a, b) => (a.avg_score ?? 0) - (b.avg_score ?? 0))
      .slice(0, 12)
      .map((r) => ({
        userId: r.user_id,
        name: r.full_name?.trim() || r.email?.split('@')[0] || 'Rep',
        score: Math.round(r.avg_score ?? 0),
      }));
  }, [reps]);

  const idleCertified = useMemo(
    () =>
      reps.filter((r) => {
        const graduated =
          (r.enrollment_status || '').toLowerCase() === 'graduated' || Boolean(r.graduated_at);
        if (!graduated) return false;
        if (!r.last_active_at) return true;
        return (Date.now() - new Date(r.last_active_at).getTime()) / 86_400_000 >= 7;
      }),
    [reps],
  );

  return (
    <ViewMotion>
      <AnalyticsCard>
        <CardHeading
          icon={TrendingUp}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
          title="Team completion trend"
          subtitle="Context only — the standup tiles tell you who needs attention today."
        />
        <div className={cn('mt-5', CHART_H.lg)}>
          {trend.length === 0 ? (
            <EmptyPanel
              title="No trend in this date range"
              hint="Widen the date range or wait for the first completions to land."
              icon={LineChartIcon}
              minHeight={0}
            />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="mgrTeamFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...CHART_GRID} vertical={false} />
                <XAxis dataKey="label" {...CHART_AXIS} minTickGap={24} />
                <YAxis
                  domain={[0, 100]}
                  width={34}
                  tickFormatter={(v) => `${v}%`}
                  {...CHART_AXIS}
                />
                <Tooltip
                  cursor={CHART_CURSOR}
                  content={<ChartTooltip valueLabel="Completion" suffix="%" />}
                />
                <Area
                  type="monotone"
                  dataKey="completion"
                  stroke="var(--blue)"
                  strokeWidth={2}
                  fill="url(#mgrTeamFill)"
                  activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--s1)' }}
                  animationDuration={700}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </AnalyticsCard>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <AnalyticsCard>
          <CardHeading
            icon={BarChart2}
            iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
            title="Skill mix this range"
            subtitle={brief.skillLeak?.sentence ?? 'Not enough scored work to name a leak.'}
          />
          <div className={cn('mt-5', CHART_H.md)}>
            {skillBars.length === 0 ? (
              <EmptyPanel
                title="Run mocks to populate skills"
                hint="Skill scores come from scored quizzes and voice practice."
                minHeight={0}
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={skillBars}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
                  barCategoryGap="32%"
                >
                  <CartesianGrid {...CHART_GRID} horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} {...CHART_AXIS} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={132}
                    {...CHART_AXIS}
                    tick={{ fill: 'var(--t2)', fontSize: 12 }}
                  />
                  <Tooltip cursor={false} content={<ChartTooltip valueLabel="Score" />} />
                  <Bar dataKey="score" radius={[0, 4, 4, 0]} animationDuration={650} maxBarSize={18}>
                    {skillBars.map((row) => (
                      <Cell key={row.name} fill={scoreToneSvg(row.score)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </AnalyticsCard>

        <AnalyticsCard>
          <CardHeading
            icon={AlertTriangle}
            iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
            title="Lowest scored reps"
            subtitle="Ranked from weakest. Open anyone below to see their readiness page."
          />
          <div className={cn('mt-5', CHART_H.md)}>
            {qualityRows.length === 0 ? (
              <EmptyPanel
                title="No scored reps in this range"
                hint="Scores appear once reps finish a graded quiz or voice call."
                minHeight={0}
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={qualityRows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid {...CHART_GRID} vertical={false} />
                  <XAxis
                    dataKey="name"
                    interval={0}
                    angle={-30}
                    textAnchor="end"
                    height={72}
                    {...CHART_AXIS}
                    tick={{ fill: 'var(--t3)', fontSize: 10 }}
                  />
                  <YAxis domain={[0, 100]} width={32} {...CHART_AXIS} />
                  <Tooltip cursor={CHART_CURSOR} content={<ChartTooltip valueLabel="Score" />} />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="var(--blue)"
                    strokeWidth={2}
                    dot={{ r: 3, fill: 'var(--blue)', strokeWidth: 0 }}
                    activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--s1)' }}
                    animationDuration={700}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </AnalyticsCard>
      </div>

      {qualityRows.length > 0 ? (
        <section>
          <p className={cn('mb-2.5', A_META)}>Jump to a rep</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {qualityRows.slice(0, 6).map((row, i) => (
              <li key={row.userId}>
                <motion.button
                  type="button"
                  onClick={() => onOpenRep(row.userId)}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08 + i * 0.04, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={{ y: -1 }}
                  className={cn(
                    'w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 text-left',
                    'hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)]',
                    A_FOCUS,
                  )}
                >
                  <span className="block truncate text-[12px] font-medium text-[color:var(--t2)]">
                    {row.name}
                  </span>
                  <span
                    className={cn(
                      'mt-0.5 block text-[18px] font-semibold tabular-nums tracking-[-0.03em]',
                      scoreToneClass(row.score),
                    )}
                  >
                    {row.score}
                  </span>
                </motion.button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <AnalyticsCard>
          <CardHeading
            icon={BookOpen}
            iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
            title="Courses people are lacking"
            subtitle="Modules with the most reps stalled behind the rest of the team."
          />
          {brief.lackingCourses.length === 0 ? (
            <AllClearNote>Nobody is behind on a module.</AllClearNote>
          ) : (
            <ul className="mt-5 space-y-4">
              {brief.lackingCourses.map((c, i) => (
                <li key={c.moduleTitle}>
                  <div className="mb-2 flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-[13px] font-medium text-[color:var(--t1)]">
                      {c.moduleTitle}
                    </span>
                    <span className={cn('shrink-0 tabular-nums', A_META)}>
                      {c.behindCount} behind
                    </span>
                  </div>
                  <ProgressBar
                    value={Math.min(100, 20 + c.behindCount * 12)}
                    tone="red"
                    delay={i * 0.05}
                  />
                  <p className={cn('mt-1.5 truncate', A_META)}>
                    {c.people.map((p) => p.name).join(', ')}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </AnalyticsCard>

        <AnalyticsCard>
          <CardHeading
            icon={Clock}
            iconShell={WORKSPACE_KPI_ICON_SHELL.neutral}
            title="Certified but idle"
            subtitle="The silent killer — certified reps who have not practiced this week."
            action={
              idleCertified.length > 0 ? (
                <ToneChip tone="amber">{idleCertified.length} idle</ToneChip>
              ) : null
            }
          />
          {idleCertified.length === 0 ? (
            <AllClearNote>Every certified rep practiced recently.</AllClearNote>
          ) : (
            <ul className="mt-3 divide-y divide-[color:var(--line2)]">
              {idleCertified.map((r) => (
                <li key={r.user_id}>
                  <button
                    type="button"
                    onClick={() => onOpenRep(r.user_id)}
                    className={cn(
                      '-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-[8px] px-2 py-2.5 text-left',
                      'transition-colors hover:bg-[color:var(--s2)]',
                      A_FOCUS,
                    )}
                  >
                    <span className="min-w-0 truncate text-[13px] font-medium text-[color:var(--t1)]">
                      {r.full_name?.trim() || r.email?.split('@')[0]}
                    </span>
                    <span className={cn('shrink-0', A_META)}>
                      {r.last_active_at
                        ? `Last ${new Date(r.last_active_at).toLocaleDateString()}`
                        : 'Never active'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </AnalyticsCard>
      </div>
    </ViewMotion>
  );
}
