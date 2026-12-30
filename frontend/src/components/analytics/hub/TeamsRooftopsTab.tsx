'use client';

import { ClipboardCheck, Gauge, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FilterChip, INK, MUTED, Pill } from '@/features/call-review/ui';
import { cn } from '@/lib/utils';
import { useTabData } from './api';
import type { TeamRowOut, TeamsOut } from './types';
import {
  AXIS, COLOR, CURSOR, Card, ChartBox, ChartTip, Empty, GRID, Loaded, LowSample, Missing, SeriesLegend, SortTable,
  clean, fmt, fmtPct, plural, sampleNote, score, useHub, useMotion, useSeries, type Column, type Series,
} from './ui';

const pct = (v: number | null, empty: string) => (v == null ? <Missing>{empty}</Missing> : fmtPct(v));

function Spark({ row }: { row: TeamRowOut }) {
  const motion = useMotion();
  if (row.sparkline_points.length < 2) return <Missing>{row.sparkline_points.length ? 'One point so far' : 'No trend'}</Missing>;
  return (
    <div role="img" aria-label={`Score trend for ${row.name}`}>
      <LineChart width={96} height={28} data={row.sparkline_points} margin={{ top: 3, right: 2, bottom: 3, left: 2 }}>
        <YAxis hide domain={[0, 100]} />
        <Line type="monotone" dataKey="score" stroke={COLOR.practice} strokeWidth={1.75} dot={false} {...motion} />
      </LineChart>
    </div>
  );
}

const AUDIT: Series[] = [
  { key: 'reviewed_calls', label: 'Reviewed calls', color: COLOR.money },
  { key: 'auto_roleplays_completed', label: 'Roleplays completed', color: COLOR.practice },
  { key: 'unreviewed_flagged_calls', label: 'Unreviewed flags', color: COLOR.bad },
];

function Audit({ data }: { data: TeamsOut }) {
  const motion = useMotion();
  const vis = useSeries();
  const a = data.coaching_audit;
  const rows = data.rows
    .filter((r) => r.reviewed_calls + r.auto_roleplays_completed + r.unreviewed_flagged_calls > 0)
    .map((r) => ({ ...r, name: clean(r.name) }));
  return (
    <Card
      title="Coaching audit"
      info="Calls managers reviewed, generated roleplays reps finished, and flagged calls still waiting."
      actions={rows.length ? <SeriesLegend series={AUDIT} state={vis} /> : null}
    >
      {a.auto_roleplays_assigned ? (
        <p className={cn('px-4 pb-3 sm:px-5', MUTED)}>
          <span className={cn('font-medium tabular-nums', INK)}>
            {a.auto_roleplays_completed} of {a.auto_roleplays_assigned}
          </span>{' '}
          assigned {a.auto_roleplays_assigned === 1 ? 'roleplay' : 'roleplays'} completed
        </p>
      ) : null}
      {!rows.length ? (
        <Empty
          icon={ClipboardCheck}
          title={a.auto_roleplays_assigned ? 'No assigned roleplays finished yet' : 'No coaching activity yet'}
          text="Reviews and follow up roleplays from flagged calls are tracked here."
          action={{ tab: 'real-calls', label: 'Open real calls' }}
        />
      ) : (
        <ChartBox height={Math.max(200, rows.length * 48 + 40)} label="Coaching audit by group">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--line2)" horizontal={false} />
              <XAxis type="number" allowDecimals={false} {...AXIS} />
              <YAxis type="category" dataKey="name" width={110} {...AXIS} />
              <Tooltip cursor={CURSOR} content={<ChartTip foot={(r) => (r.auto_roleplays_assigned ? `${r.auto_roleplays_assigned} roleplays assigned` : null)} />} />
              {AUDIT.map((s) => (
                <Bar key={s.key} dataKey={s.key} name={s.label} stackId="a" fill={s.color} maxBarSize={24} hide={vis.off(s.key)} {...motion} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </ChartBox>
      )}
    </Card>
  );
}

function Benchmark({ data }: { data: TeamsOut }) {
  const motion = useMotion();
  const vis = useSeries();
  const rows = data.rows.filter((r) => r.avg_practice_score != null || r.avg_call_score != null).map((r) => ({ ...r, name: clean(r.name) }));
  const top = data.benchmark.top_20_score;
  const series: Series[] = [
    ...(rows.some((r) => r.avg_practice_score != null) ? [{ key: 'avg_practice_score', label: 'Practice', color: COLOR.practice }] : []),
    ...(rows.some((r) => r.avg_call_score != null) ? [{ key: 'avg_call_score', label: 'Real calls', color: COLOR.calls }] : []),
    ...(top != null ? [{ key: 'top', label: `Top 20% (${fmt(top)})`, color: COLOR.muted, dashed: true }] : []),
  ];
  return (
    <Card
      title="Store benchmark"
      info="Each group's average scores. The dashed line is the 80th percentile of individual rep averages."
      badge={<LowSample of={data.benchmark} noun="rep" />}
      actions={rows.length ? <SeriesLegend series={series} state={vis} /> : null}
    >
      {!rows.length ? (
        <Empty icon={Gauge} title="No scores to compare yet" text="Benchmarks appear once reps complete scored sessions." action="practice" />
      ) : (
        <ChartBox height={260} label="Average scores by group against the top 20 percent">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="name" {...AXIS} />
              <YAxis domain={[0, 100]} width={36} {...AXIS} />
              <Tooltip cursor={CURSOR} content={<ChartTip foot={(r) => sampleNote(r.sample_size)} />} />
              {series
                .filter((s) => s.key !== 'top')
                .map((s) => (
                  <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={36} hide={vis.off(s.key)} {...motion} />
                ))}
              {top != null && !vis.off('top') ? <ReferenceLine y={top} stroke={COLOR.muted} strokeDasharray="5 5" /> : null}
            </BarChart>
          </ResponsiveContainer>
        </ChartBox>
      )}
    </Card>
  );
}

export function TeamsRooftopsTab() {
  const { view, update, options } = useHub();
  const query = useTabData('teams', view.filters, view.groupBy);
  const src = view.filters.source;
  return (
    <Loaded query={query}>
      {(d) => {
        const cov = d.data_coverage;
        const cols: Column<TeamRowOut>[] = [
          {
            key: 'name',
            label: d.group_by === 'rooftop' ? 'Rooftop' : 'Role',
            sort: (r) => r.name,
            render: (r) => (
              <span className="flex items-center gap-2 whitespace-nowrap font-medium">
                {clean(r.name)} <LowSample of={r} noun="session" />
              </span>
            ),
          },
          { key: 'active', label: 'Active reps', sort: (r) => r.active_reps, render: (r) => (r.total_reps ? `${r.active_reps} of ${r.total_reps}` : <Missing>No reps</Missing>) },
          { key: 'goal', label: 'Goal met', sort: (r) => r.goal_attainment_pct, render: (r) => pct(r.goal_attainment_pct, 'No reps') },
          ...(src !== 'real_calls' ? [{ key: 'practice', label: 'Practice', sort: (r: TeamRowOut) => r.avg_practice_score, render: (r: TeamRowOut) => score(r.avg_practice_score) }] : []),
          ...(src !== 'practice' ? [{ key: 'calls', label: 'Real calls', sort: (r: TeamRowOut) => r.avg_call_score, render: (r: TeamRowOut) => score(r.avg_call_score, 'No calls') }] : []),
          { key: 'trend', label: 'Trend', render: (r) => <Spark row={r} /> },
          { key: 'gap', label: 'Top skill gap', sort: (r) => r.top_skill_gap, className: 'whitespace-nowrap', render: (r) => (r.top_skill_gap ? clean(r.top_skill_gap) : <Missing>{r.sample_size ? 'None found' : 'No scores'}</Missing>) },
          { key: 'review', label: 'Reviewed', sort: (r) => r.manager_review_rate_pct, render: (r) => pct(r.manager_review_rate_pct, 'No flags') },
          { key: 'assigned', label: 'Roleplays assigned', sort: (r) => r.auto_roleplays_assigned, render: (r) => (r.auto_roleplays_assigned || <Missing>None</Missing>) },
        ];
        return (
          <>
            <Card
              title={d.group_by === 'rooftop' ? 'Rooftop leaderboard' : 'Team leaderboard'}
              info={`Goal met is the share of reps with at least ${d.meta.practice_goal} roleplays in this range. Reviewed is the share of flagged calls a manager handled.`}
              badge={
                <span className="flex flex-wrap gap-1.5">
                  {cov.total_roleplays ? <Pill>{plural(cov.total_roleplays, 'roleplay')}</Pill> : null}
                  {cov.total_calls ? <Pill>{plural(cov.total_calls, 'call')}</Pill> : null}
                  <Pill>{cov.crm_connected ? 'CRM connected' : 'CRM not connected'}</Pill>
                </span>
              }
              actions={
                (options?.rooftops.length ?? 0) > 1 ? (
                  <div role="group" aria-label="Group by" className="flex gap-1">
                    <FilterChip on={d.group_by === 'rooftop'} onClick={() => update({ groupBy: 'rooftop' })}>
                      Rooftop
                    </FilterChip>
                    <FilterChip on={d.group_by === 'role'} onClick={() => update({ groupBy: 'role' })}>
                      Role
                    </FilterChip>
                  </div>
                ) : null
              }
            >
              {d.rows.length ? (
                <SortTable
                  rows={d.rows}
                  columns={cols}
                  rowKey={(r) => r.id}
                  onRow={
                    options?.viewer === 'rep'
                      ? undefined
                      : (r) => update({ tab: 'reps', filters: d.group_by === 'rooftop' ? { ...view.filters, rooftop_id: r.id, role: null } : { ...view.filters, role: r.name } })
                  }
                />
              ) : (
                <Empty icon={Users} title="No reps here yet" text="Teams show up once reps join a rooftop." action="team" />
              )}
            </Card>
            {d.rows.length ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <Audit data={d} />
                <Benchmark data={d} />
              </div>
            ) : null}
          </>
        );
      }}
    </Loaded>
  );
}
