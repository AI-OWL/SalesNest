'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  Minus,
  UserRoundSearch,
} from 'lucide-react';
import {
  CardHeading,
  CHART_AXIS,
  CHART_GRID,
  CHART_H,
  ChartAreaGradientDef,
  ChartTooltip,
} from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import {
  CompareWithOtherBranches,
  OwnerSelectBranchEmpty,
} from '@/features/owner-portfolio/branch';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  PeopleEmptyState,
  PeopleKpiTiles,
  PeopleSegmentedBar,
  PR,
} from '@/features/owner-portfolio/people-readiness/peopleUi';
import type {
  PeopleReadinessModel,
  PerformanceTrendRep,
} from '@/features/owner-portfolio/people-readiness/model';
import { cn } from '@/lib/utils';

const DIRECTION_META = {
  improving: { label: 'Improving', color: 'var(--g)' },
  declining: { label: 'Declining', color: 'var(--r)' },
  stable: { label: 'Stable', color: 'var(--t3)' },
} as const;

type LatestPoint = {
  id: string;
  name: string;
  store: string;
  direction: PerformanceTrendRep['direction'];
  change: number;
  readinessScore: number;
  performanceScore: number;
};

type StoreTrendRow = {
  store: string;
  reps: number;
  improving: number;
  declining: number;
  stable: number;
  avgChange: number;
};

/** Rooftop rollup of rep trend direction — worst decline first. */
function buildStoreTrendRows(trends: PerformanceTrendRep[]): StoreTrendRow[] {
  const byStore = new Map<string, PerformanceTrendRep[]>();
  for (const rep of trends) {
    const bucket = byStore.get(rep.store);
    if (bucket) bucket.push(rep);
    else byStore.set(rep.store, [rep]);
  }

  return [...byStore.entries()]
    .map(([store, reps]) => ({
      store,
      reps: reps.length,
      improving: reps.filter((r) => r.direction === 'improving').length,
      declining: reps.filter((r) => r.direction === 'declining').length,
      stable: reps.filter((r) => r.direction === 'stable').length,
      avgChange: Math.round(reps.reduce((sum, r) => sum + r.change, 0) / reps.length),
    }))
    .sort(
      (a, b) =>
        b.declining - a.declining || a.avgChange - b.avgChange || a.store.localeCompare(b.store),
    );
}

function changeToneClass(change: number) {
  if (change >= 3) return 'text-[color:var(--g)]';
  if (change <= -3) return 'text-[color:var(--r)]';
  return 'text-[color:var(--t2)]';
}

function formatChange(change: number) {
  return `${change > 0 ? '+' : ''}${change}`;
}

function TrendScatterTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: LatestPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]!.payload;
  const meta = DIRECTION_META[row.direction];
  return (
    <div className="min-w-[190px] rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.16)]">
      <p className="text-[13px] font-semibold text-[color:var(--t1)]">{row.name}</p>
      <p className={cn('mt-0.5 text-[12px]', PR.faint)}>{row.store}</p>
      <div className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-[12px]">
        <span className={PR.dim}>Readiness</span>
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">{row.readinessScore}</span>
        <span className={PR.dim}>Performance</span>
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">{row.performanceScore}</span>
        <span className={PR.dim}>90-day trend</span>
        <span className="font-semibold tabular-nums" style={{ color: meta.color }}>
          {row.change > 0 ? '+' : ''}{row.change} · {meta.label}
        </span>
      </div>
    </div>
  );
}

export function PerformanceTrendsTab({ model }: { model: PeopleReadinessModel }) {
  const [repId, setRepId] = useState('');
  const branchName = model.activeBranch?.name ?? null;

  const storeRows = useMemo(
    () => buildStoreTrendRows(model.performanceTrends),
    [model.performanceTrends],
  );

  const scoped = useMemo(
    () =>
      branchName
        ? model.performanceTrends.filter((rep) => rep.store === branchName)
        : [],
    [model.performanceTrends, branchName],
  );

  const selected = scoped.find((rep) => rep.id === repId) ?? scoped[0] ?? null;

  useEffect(() => {
    if (selected && selected.id !== repId) setRepId(selected.id);
  }, [selected, repId]);

  const latest = useMemo<LatestPoint[]>(
    () =>
      scoped.flatMap((rep) => {
        const point = rep.points[rep.points.length - 1];
        return point
          ? [{
              id: rep.id,
              name: rep.name,
              store: rep.store,
              direction: rep.direction,
              change: rep.change,
              readinessScore: point.readinessScore,
              performanceScore: point.performanceScore,
            }]
          : [];
      }),
    [scoped],
  );

  const improving = scoped.filter((rep) => rep.direction === 'improving');
  const declining = scoped.filter((rep) => rep.direction === 'declining');
  const stable = scoped.filter((rep) => rep.direction === 'stable');
  const scopeLabel = branchName ? `at ${branchName}` : '';
  const paged = usePeoplePagedRows(storeRows);

  if (!branchName) {
    return <OwnerSelectBranchEmpty tabName="Performance Trends" />;
  }

  if (scoped.length === 0) {
    return (
      <PeoplePanel>
        <PeopleEmptyState
          icon={Activity}
          title={`No 90-day performance trends yet at ${branchName}`}
          detail="Trends appear after a rep has dated quiz, completion, or roleplay activity in at least two periods."
        />
      </PeoplePanel>
    );
  }

  return (
    <div className={PR.gapCards}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className={cn('text-[15px] font-semibold tracking-[-0.02em]', PR.text)}>
            Performance trends
          </h2>
          <p className={cn('mt-0.5 max-w-3xl text-[12.5px]', PR.dim)}>
            Last 90 days of quiz scores, call results, roleplay pass rate, and completion pace.
          </p>
        </div>
        <OwnerSelect
          value={selected?.id ?? ''}
          onValueChange={setRepId}
          ariaLabel="Select rep performance trend"
          className="min-w-[220px]"
          leading={<UserRoundSearch className="size-3.5 opacity-60" aria-hidden />}
          options={scoped.map((rep) => ({
            value: rep.id,
            label: rep.name,
          }))}
        />
      </div>

      <PeopleKpiTiles
        tiles={[
          {
            label: 'Improving',
            value: String(improving.length),
            sub: `Performance up 3+ points ${scopeLabel}`,
            icon: ArrowUpRight,
            tone: 'green',
          },
          {
            label: 'Declining',
            value: String(declining.length),
            sub: `Performance down 3+ points ${scopeLabel}`,
            icon: ArrowDownRight,
            tone: 'amber',
          },
          {
            label: 'Stable',
            value: String(stable.length),
            sub: `Change within ±2 points ${scopeLabel}`,
            icon: Minus,
            tone: 'blue',
          },
        ]}
      />

      <CompareWithOtherBranches>
        <PeoplePagedTableShell
        icon={Building2}
        iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
        title="Trend by dealership"
        subtitle={`${storeRows.length} rooftops · Most declining reps first`}
        columns={
          <>
            <TeamTableHeadCell>Dealership</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[90px]">Reps</TeamTableHeadCell>
            <TeamTableHeadCell className="min-w-[150px]">Trend mix</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[100px]">Improving</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[100px]">Declining</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[110px]">Avg 90-day</TeamTableHeadCell>
          </>
        }
        colSpan={6}
        empty="No dealerships have trend data yet."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[820px]"
      >
        {paged.slice.map((row, i) => (
          <TeamTableDataRow
            key={row.store}
            index={i}
            className={cn(
              row.store === branchName && 'bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)]',
            )}
          >
            <TeamTableCell compact>
              <p className="truncate font-medium text-[color:var(--t1)]">{row.store}</p>
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.reps}
            </TeamTableCell>
            <TeamTableCell compact>
              <PeopleSegmentedBar
                className="h-[6px] min-w-[110px]"
                segments={[
                  {
                    key: 'improving',
                    pct: Math.round((row.improving / row.reps) * 100),
                    color: DIRECTION_META.improving.color,
                  },
                  {
                    key: 'stable',
                    pct: Math.round((row.stable / row.reps) * 100),
                    color: DIRECTION_META.stable.color,
                  },
                  {
                    key: 'declining',
                    pct: Math.round((row.declining / row.reps) * 100),
                    color: DIRECTION_META.declining.color,
                  },
                ]}
              />
            </TeamTableCell>
            <TeamTableCell compact>
              <span
                className={cn(
                  'text-[13px] font-semibold tabular-nums',
                  row.improving > 0 ? 'text-[color:var(--g)]' : 'text-[color:var(--t2)]',
                )}
              >
                {row.improving}
              </span>
            </TeamTableCell>
            <TeamTableCell compact>
              <span
                className={cn(
                  'text-[13px] font-semibold tabular-nums',
                  row.declining > 0 ? 'text-[color:var(--r)]' : 'text-[color:var(--t2)]',
                )}
              >
                {row.declining}
              </span>
            </TeamTableCell>
            <TeamTableCell compact>
              <span
                className={cn(
                  'text-[13px] font-semibold tabular-nums',
                  changeToneClass(row.avgChange),
                )}
              >
                {formatChange(row.avgChange)} pts
              </span>
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
      </CompareWithOtherBranches>

      {selected ? (
        <PeoplePanel>
          <CardHeading
            icon={Activity}
            iconShell={
              selected.direction === 'declining'
                ? WORKSPACE_KPI_ICON_SHELL.orange
                : WORKSPACE_KPI_ICON_SHELL.emerald
            }
            title={`${selected.name} · 90-day trajectory`}
            subtitle={`${selected.store} · ${DIRECTION_META[selected.direction].label} ${selected.change > 0 ? '+' : ''}${selected.change} points`}
          />
          <div className={cn('mt-5', CHART_H.lg)}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={selected.points} margin={{ top: 16, right: 16, left: 0, bottom: 8 }}>
                <defs>
                  <ChartAreaGradientDef
                    id="performanceTrendFill"
                    color={DIRECTION_META[selected.direction].color}
                    topOpacity={0.26}
                  />
                </defs>
                <CartesianGrid {...CHART_GRID} vertical={false} strokeOpacity={0.7} />
                <XAxis
                  dataKey="date"
                  {...CHART_AXIS}
                  tickMargin={10}
                  tickFormatter={(value) =>
                    new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })
                  }
                />
                <YAxis domain={[0, 100]} {...CHART_AXIS} width={40} tickMargin={8} />
                <Tooltip content={<ChartTooltip />} />
                <Legend
                  verticalAlign="top"
                  align="right"
                  height={26}
                  iconType="plainline"
                  wrapperStyle={{ fontSize: 12, color: 'var(--t2)' }}
                />
                <Area
                  type="monotone"
                  dataKey="performanceScore"
                  name="Performance"
                  stroke={DIRECTION_META[selected.direction].color}
                  fill="url(#performanceTrendFill)"
                  strokeWidth={2.75}
                />
                <Line type="monotone" dataKey="quizScore" name="Quiz" stroke="var(--blue)" strokeWidth={1.75} dot={false} connectNulls />
                <Line type="monotone" dataKey="callScore" name="Call / roleplay" stroke="var(--a)" strokeWidth={1.75} dot={false} connectNulls />
                <Line type="monotone" dataKey="completionPace" name="Completion pace" stroke="var(--t3)" strokeDasharray="5 4" strokeWidth={1.5} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </PeoplePanel>
      ) : null}

      <PeoplePanel>
        <CardHeading
          icon={UserRoundSearch}
          iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
          title="Readiness vs performance"
          subtitle={`${latest.length} reps ${scopeLabel} · X = current readiness · Y = current LMS performance · Green improving · Red declining`}
        />
        <div className={cn('mt-5', CHART_H.lg)}>
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 12, right: 18, left: 4, bottom: 28 }}>
              <CartesianGrid {...CHART_GRID} vertical={false} strokeOpacity={0.65} />
              <XAxis
                type="number"
                dataKey="readinessScore"
                domain={[0, 100]}
                {...CHART_AXIS}
                label={{ value: 'Readiness score →', position: 'insideBottom', offset: -16, fill: 'var(--t2)', fontSize: 11 }}
              />
              <YAxis
                type="number"
                dataKey="performanceScore"
                domain={[0, 100]}
                {...CHART_AXIS}
                width={42}
                label={{ value: 'Performance →', angle: -90, position: 'insideLeft', fill: 'var(--t2)', fontSize: 11 }}
              />
              <ZAxis range={[70, 70]} />
              <Tooltip content={<TrendScatterTooltip />} />
              <Legend verticalAlign="top" align="right" height={28} wrapperStyle={{ fontSize: 12 }} />
              {(['improving', 'declining', 'stable'] as const).map((direction) => (
                <Scatter
                  key={direction}
                  name={DIRECTION_META[direction].label}
                  data={latest.filter((point) => point.direction === direction)}
                  fill={DIRECTION_META[direction].color}
                />
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </PeoplePanel>
    </div>
  );
}
