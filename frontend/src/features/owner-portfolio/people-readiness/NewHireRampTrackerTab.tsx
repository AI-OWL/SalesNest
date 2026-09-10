'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GraduationCap, Timer, Users } from 'lucide-react';
import {
  CardHeading,
  CHART_AXIS,
  CHART_GRID,
  CHART_H,
  ChartAreaGradientDef,
  ChartTooltip,
} from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  PeopleComparisonStrip,
  PeopleEmptyState,
  PeopleKpiTiles,
  PR,
} from '@/features/owner-portfolio/people-readiness/peopleUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import { OwnerSelectBranchEmpty } from '@/features/owner-portfolio/branch';
import { cn } from '@/lib/utils';
import {
  buildRampCurveForReps,
  type PeopleReadinessModel,
} from '@/features/owner-portfolio/people-readiness/model';

function CohortDot(props: Record<string, unknown>) {
  const cx = props.cx as number | undefined;
  const cy = props.cy as number | undefined;
  if (cx == null || cy == null) return null;
  return (
    <circle
      cx={cx}
      cy={cy}
      r={5}
      fill="var(--blue)"
      stroke="var(--s3)"
      strokeWidth={2.5}
    />
  );
}

function CohortScoreLabel(props: Record<string, unknown>) {
  const x = props.x as number | string | undefined;
  const y = props.y as number | string | undefined;
  const value = props.value as number | string | undefined;
  if (x == null || y == null || value == null) return null;
  const nx = typeof x === 'number' ? x : Number(x);
  const ny = typeof y === 'number' ? y : Number(y);
  if (Number.isNaN(nx) || Number.isNaN(ny)) return null;
  return (
    <text
      x={nx}
      y={ny - 12}
      textAnchor="middle"
      fill="var(--t1)"
      fontSize={11}
      fontWeight={600}
    >
      {value}
    </text>
  );
}

export function NewHireRampTrackerTab({ model }: { model: PeopleReadinessModel }) {
  const branchName = model.activeBranch?.name ?? null;
  const [storeFilter, setStoreFilter] = useState(branchName ?? 'all');
  const [cohortFilter, setCohortFilter] = useState('all');

  useEffect(() => {
    if (branchName) setStoreFilter(branchName);
  }, [branchName]);

  const cohortOptions = useMemo(() => {
    const pool =
      storeFilter === 'all'
        ? model.rampReps
        : model.rampReps.filter((r) => r.store === storeFilter);
    return [...new Set(pool.map((r) => r.cohortMonth))];
  }, [model.rampReps, storeFilter]);

  useEffect(() => {
    if (cohortFilter !== 'all' && !cohortOptions.includes(cohortFilter)) {
      setCohortFilter('all');
    }
  }, [cohortFilter, cohortOptions]);

  const rows = useMemo(() => {
    return model.rampReps.filter((r) => {
      if (storeFilter !== 'all' && r.store !== storeFilter) return false;
      if (cohortFilter !== 'all' && r.cohortMonth !== cohortFilter) return false;
      return true;
    });
  }, [model.rampReps, storeFilter, cohortFilter]);

  const rampCurve = useMemo(
    () => buildRampCurveForReps(rows, model.historicalAvgDaysToCert),
    [rows, model.historicalAvgDaysToCert],
  );

  const paged = usePeoplePagedRows(rows, 10);
  const avgModule =
    rows.length > 0
      ? Math.round(rows.reduce((s, r) => s + r.currentModule, 0) / rows.length)
      : 0;
  const avgProjected =
    rows.length > 0
      ? Math.round(rows.reduce((s, r) => s + r.projectedDaysToCert, 0) / rows.length)
      : 0;
  const historicalAvg = model.historicalAvgDaysToCert;
  const rampDaysDelta =
    avgProjected > 0 && historicalAvg != null ? avgProjected - historicalAvg : null;
  const latest = rampCurve[rampCurve.length - 1];
  const latestGap = latest ? latest.benchmarkScore - latest.cohortScore : 0;

  const filterLabel =
    storeFilter === 'all' && cohortFilter === 'all'
      ? 'All new hires'
      : [storeFilter !== 'all' ? storeFilter : null, cohortFilter !== 'all' ? cohortFilter : null]
          .filter(Boolean)
          .join(' · ');

  const curveName =
    cohortFilter !== 'all'
      ? `${cohortFilter} cohort`
      : storeFilter !== 'all'
        ? 'Store cohort'
        : 'Current cohorts';

  if (!branchName) {
    return <OwnerSelectBranchEmpty tabName="New Hire Ramp" />;
  }

  return (
    <div className={PR.gapCards}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={cn('text-[12.5px]', PR.dim)}>
          Cohort ramp for the first 90 days vs historical benchmark, plus certification pace.
        </p>
        <div className="flex flex-wrap gap-2">
          <OwnerSelect
            value={cohortFilter}
            onValueChange={setCohortFilter}
            size="sm"
            ariaLabel="Filter by cohort"
            placeholder="Cohort"
            className="min-w-[150px]"
            options={[
              { value: 'all', label: 'All cohorts' },
              ...cohortOptions.map((c) => ({ value: c, label: c })),
            ]}
          />
        </div>
      </div>

      <PeopleKpiTiles
        tiles={[
          {
            label: 'New hires in view',
            value: String(rows.length),
            sub: filterLabel,
            icon: Users,
            tone: 'blue',
          },
          {
            label: 'Avg module',
            value: rows.length ? `${avgModule} / 13` : '—',
            sub: 'Current curriculum position',
            icon: GraduationCap,
            tone: 'green',
          },
          {
            label: 'This cohort',
            value: avgProjected ? `${avgProjected}d` : '—',
            sub:
              rows.length === 0
                ? 'No hires in this filter'
                : rampDaysDelta == null
                  ? 'Projected days to certification'
                  : rampDaysDelta > 0
                    ? `${rampDaysDelta}d slower than history`
                    : rampDaysDelta < 0
                      ? `${Math.abs(rampDaysDelta)}d faster than history`
                      : 'Matches historical pace',
            icon: Timer,
            tone: rampDaysDelta != null && rampDaysDelta > 0 ? 'amber' : 'green',
          },
          {
            label: 'Historical cohort',
            value: historicalAvg != null ? `${historicalAvg}d` : '—',
            sub: 'Completed hires · average days to cert',
            icon: Timer,
            tone: 'blue',
          },
        ]}
      />

      <PeoplePanel>
        <CardHeading
          icon={GraduationCap}
          iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
          title="Ramp curve · first 90 days"
          subtitle={
            rows.length === 0
              ? 'No new hires match the current store / cohort filters.'
              : `Readiness trajectory for ${filterLabel.toLowerCase()} vs historical benchmark.`
          }
        />
        {rows.length === 0 ? (
          <PeopleEmptyState
            icon={GraduationCap}
            title="No ramp curve for this filter"
            detail="Select a different store or cohort to view the 90-day trajectory."
          />
        ) : (
          <div className="mt-5">
            <div className={CHART_H.lg}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={rampCurve} margin={{ top: 28, right: 16, left: 0, bottom: 8 }}>
                  <defs>
                    <ChartAreaGradientDef
                      id="peopleRampCohortFill"
                      color="var(--blue)"
                      topOpacity={0.3}
                    />
                  </defs>
                  <CartesianGrid {...CHART_GRID} vertical={false} strokeOpacity={0.7} />
                  <XAxis
                    dataKey="day"
                    {...CHART_AXIS}
                    tickMargin={10}
                    tickFormatter={(v) => `D${v}`}
                  />
                  <YAxis domain={[0, 100]} {...CHART_AXIS} width={40} tickMargin={8} />
                  <Tooltip
                    cursor={{ stroke: 'var(--line2)', strokeWidth: 1 }}
                    content={<ChartTooltip />}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    height={24}
                    iconType="plainline"
                    wrapperStyle={{ fontSize: 12, color: 'var(--t2)' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="cohortScore"
                    name={curveName}
                    stroke="var(--blue)"
                    fill="url(#peopleRampCohortFill)"
                    strokeWidth={2.5}
                    dot={(props) => <CohortDot {...props} />}
                    activeDot={{ r: 6, stroke: 'var(--s3)', strokeWidth: 2.5, fill: 'var(--blue)' }}
                  >
                    <LabelList
                      dataKey="cohortScore"
                      content={(props) => <CohortScoreLabel {...props} />}
                    />
                  </Area>
                  <Line
                    type="monotone"
                    dataKey="benchmarkScore"
                    name="Historical benchmark"
                    stroke="var(--t3)"
                    strokeDasharray="6 5"
                    strokeWidth={1.75}
                    strokeOpacity={0.55}
                    dot={false}
                    activeDot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            {latest ? (
              <PeopleComparisonStrip icon={Timer}>
                At day 90, the cohort sits at{' '}
                <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                  {latest.cohortScore}
                </span>{' '}
                vs benchmark{' '}
                <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                  {latest.benchmarkScore}
                </span>
                {': '}
                <span
                  className={cn(
                    'font-semibold tabular-nums',
                    latestGap > 0
                      ? 'text-[color:var(--a)]'
                      : latestGap < 0
                        ? 'text-[color:var(--g)]'
                        : 'text-[color:var(--t1)]',
                  )}
                >
                  {latestGap > 0
                    ? `${latestGap} pts behind`
                    : latestGap < 0
                      ? `${Math.abs(latestGap)} pts ahead`
                      : 'on pace'}
                </span>
                .
              </PeopleComparisonStrip>
            ) : null}
          </div>
        )}
      </PeoplePanel>

      <PeoplePagedTableShell
        icon={GraduationCap}
        iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
        title="New hire certification tracker"
        subtitle={`${rows.length} hire${rows.length === 1 ? '' : 's'} · Module progress and days to certification`}
        minWidthClass="min-w-[820px]"
        scrollBody={false}
        columns={
          <>
            <TeamTableHeadCell>Rep</TeamTableHeadCell>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[100px]">Start</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[88px]">Cohort</TeamTableHeadCell>
            <TeamTableHeadCell className="min-w-[160px]">Module</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[140px] text-right">Days to cert</TeamTableHeadCell>
          </>
        }
        colSpan={6}
        empty="No new hires match these filters."
        emptyContent={
          <PeopleEmptyState
            icon={GraduationCap}
            title="No new hires in view"
            detail="Adjust store or cohort filters to see certification progress."
          />
        }
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
      >
        {paged.slice.map((r, i) => {
          const delta =
            r.actualDaysToCert != null ? r.actualDaysToCert - r.projectedDaysToCert : null;
          const modulePct = Math.round((r.currentModule / Math.max(r.totalModules, 1)) * 100);
          const paceLabel =
            delta == null ? 'In progress' : delta <= 0 ? 'On pace' : `${delta}d behind`;
          const paceClass =
            delta == null
              ? 'text-[color:var(--t2)]'
              : delta <= 0
                ? 'text-[color:var(--g)]'
                : 'text-[color:var(--a)]';

          return (
            <TeamTableDataRow key={r.id} index={i}>
              <TeamTableCell compact className="font-medium text-[color:var(--t1)]">
                {r.name}
              </TeamTableCell>
              <TeamTableCell compact className="truncate text-[color:var(--t2)]">
                {r.store}
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {r.startDate}
              </TeamTableCell>
              <TeamTableCell compact className="text-[color:var(--t2)]">
                {r.cohortMonth}
              </TeamTableCell>
              <TeamTableCell compact>
                <div className="flex items-center gap-3">
                  <span className="w-12 shrink-0 tabular-nums text-[13px] text-[color:var(--t1)]">
                    {r.currentModule}
                    <span className="text-[color:var(--t2)]">/{r.totalModules}</span>
                  </span>
                  <div
                    className="h-1.5 min-w-[72px] flex-1 overflow-hidden rounded-full bg-[color:var(--s4)]"
                    role="progressbar"
                    aria-valuenow={modulePct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Module progress ${modulePct}%`}
                  >
                    <div
                      className="h-full rounded-full bg-[color:var(--blue)]"
                      style={{ width: `${modulePct}%` }}
                    />
                  </div>
                  <span className="w-9 shrink-0 text-right text-[12px] tabular-nums text-[color:var(--t2)]">
                    {modulePct}%
                  </span>
                </div>
              </TeamTableCell>
              <TeamTableCell compact className="text-right">
                <p className="tabular-nums text-[13px] font-medium text-[color:var(--t1)]">
                  {r.projectedDaysToCert}
                  <span className="font-normal text-[color:var(--t2)]">d</span>
                  {r.actualDaysToCert != null ? (
                    <span className="font-normal text-[color:var(--t2)]">
                      {' '}
                      → {r.actualDaysToCert}d
                    </span>
                  ) : null}
                </p>
                <p className={cn('mt-0.5 text-[11.5px] font-medium', paceClass)}>{paceLabel}</p>
              </TeamTableCell>
            </TeamTableDataRow>
          );
        })}
      </PeoplePagedTableShell>
    </div>
  );
}
