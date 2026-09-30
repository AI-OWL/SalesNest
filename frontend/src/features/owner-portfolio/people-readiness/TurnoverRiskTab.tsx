'use client';

import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  ChevronDown,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  CardHeading,
  CHART_AXIS,
  CHART_GRID,
  CHART_H,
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
  PeopleEmptyState,
  PeopleHeadlineStat,
  PR,
} from '@/features/owner-portfolio/people-readiness/peopleUi';
import { OwnerSelectBranchEmpty } from '@/features/owner-portfolio/branch';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import type {
  PeopleReadinessModel,
  TurnoverRiskRow,
} from '@/features/owner-portfolio/people-readiness/model';

type SortDir = 'desc' | 'asc';

/** Chart order: Red → Yellow → Green */
const BAND_CHART = [
  {
    key: 'Red',
    label: 'Red',
    legend: 'At risk',
    color: 'var(--r)',
    soft: 'color-mix(in oklab, var(--r) 9%, transparent)',
  },
  {
    key: 'Yellow',
    label: 'Yellow',
    legend: 'Watch',
    color: 'var(--a)',
    soft: 'color-mix(in oklab, var(--a) 9%, transparent)',
  },
  {
    key: 'Green',
    label: 'Green',
    legend: 'Ready',
    color: 'var(--g)',
    soft: 'color-mix(in oklab, var(--g) 10%, transparent)',
  },
] as const;

type TenurePoint = {
  bandKey: string;
  label: string;
  legend: string;
  avgTenureMonths: number;
  sampleSize: number;
  inferred: boolean;
  display: string;
  color: string;
  soft: string;
};

function riskScoreClass(score: number) {
  if (score >= 70) return 'text-[color:var(--r)]';
  if (score >= 40) return 'text-[color:var(--a)]';
  return 'text-[color:var(--t2)]';
}

function TenureTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: TenurePoint }>;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]!.payload;
  return (
    <div className="min-w-[176px] rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.16)]">
      <p className="flex items-center gap-1.5 text-sn-sm font-semibold text-[color:var(--t1)]">
        <span
          className="size-2.5 rounded-full ring-2 ring-[color:var(--s3)]"
          style={{ background: row.color }}
          aria-hidden
        />
        {row.legend}
        <span className={cn('ml-0.5 text-sn-xs font-medium', PR.faint)}>({row.label})</span>
      </p>
      <p className={cn('mt-1.5 text-sn-sm', PR.dim)}>
        <>
          Avg tenure{' '}
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">
            {row.avgTenureMonths.toFixed(1)} months
          </span>
          <span className="mx-1.5 text-[color:var(--t2)]">·</span>
          {row.inferred ? (
            <span className="italic text-[color:var(--t2)]">modeled (no live sample)</span>
          ) : (
            <>n={row.sampleSize}</>
          )}
        </>
      </p>
    </div>
  );
}

function BandXTick(props: {
  x?: number;
  y?: number;
  payload?: { value?: string };
  chartData: TenurePoint[];
}) {
  const { x = 0, y = 0, payload, chartData } = props;
  const point = chartData.find((d) => d.label === payload?.value);
  if (!point) return null;
  return (
    <g transform={`translate(${x},${y})`}>
      <rect x={-18} y={6} width={36} height={3} rx={1.5} fill={point.color} fillOpacity={0.85} />
      <text
        x={0}
        y={26}
        textAnchor="middle"
        fill="var(--t2)"
        fontSize={11.5}
        fontWeight={600}
      >
        {point.label}
      </text>
    </g>
  );
}

function BandDot(props: {
  cx?: number;
  cy?: number;
  payload?: TenurePoint;
}) {
  const { cx = 0, cy = 0, payload } = props;
  if (!payload || cx == null || cy == null) return null;
  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={11}
        fill={payload.color}
        fillOpacity={payload.inferred ? 0.08 : 0.16}
      />
      <circle
        cx={cx}
        cy={cy}
        r={6.5}
        fill={payload.inferred ? 'var(--s3)' : payload.color}
        stroke={payload.color}
        strokeWidth={payload.inferred ? 2 : 2.75}
        strokeOpacity={payload.inferred ? 0.7 : 1}
      />
    </g>
  );
}

function TenureLabel(props: {
  x?: number;
  y?: number;
  value?: string | number;
  payload?: TenurePoint;
}) {
  const { x = 0, y = 0, value, payload } = props;
  if (!payload) return null;
  const label = String(value ?? payload.display ?? '');
  const w = Math.max(44, label.length * 7.2 + 14);
  const h = 22;
  return (
    <g transform={`translate(${x},${y - 18})`} opacity={payload.inferred ? 0.7 : 1}>
      <rect
        x={-w / 2}
        y={-h + 4}
        width={w}
        height={h}
        rx={7}
        fill="var(--s3)"
        stroke="color-mix(in oklab, var(--t1) 10%, transparent)"
        strokeWidth={1}
      />
      <text
        x={0}
        y={-3}
        textAnchor="middle"
        fill="var(--t1)"
        fontSize={12}
        fontWeight={700}
        className="tabular-nums"
      >
        {label}
      </text>
    </g>
  );
}

export function TurnoverRiskTab({ model }: { model: PeopleReadinessModel }) {
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const branchName = model.activeBranch?.name ?? null;

  const branchReps = useMemo(() => {
    if (!branchName) return [];
    return model.reps.filter((r) => r.store === branchName);
  }, [model.reps, branchName]);

  const branchTurnover = useMemo(() => {
    if (!branchName) return [];
    return model.turnover.filter((t) => t.store === branchName);
  }, [model.turnover, branchName]);

  const sorted = useMemo(() => {
    const next = [...branchTurnover].sort((a, b) =>
      sortDir === 'desc' ? b.riskScore - a.riskScore : a.riskScore - b.riskScore,
    );
    return next;
  }, [branchTurnover, sortDir]);

  const paged = usePeoplePagedRows(sorted, 8);
  const selected = selectedId ? sorted.find((r) => r.id === selectedId) ?? null : null;

  const chartData = useMemo<TenurePoint[]>(() => {
    return BAND_CHART.flatMap((meta) => {
      const band = meta.key.toLowerCase();
      const bandReps = branchReps.filter((r) => r.band === band);
      if (bandReps.length === 0) return [];
      const avgDays = Math.round(
        bandReps.reduce((sum, r) => sum + r.tenureDays, 0) / bandReps.length,
      );
      const months = Math.round((avgDays / 30) * 10) / 10;
      return [
        {
          bandKey: meta.key,
          label: meta.label,
          legend: meta.legend,
          avgTenureMonths: months,
          sampleSize: bandReps.length,
          inferred: false,
          display: `${months.toFixed(1)} months`,
          color: meta.color,
          soft: meta.soft,
        },
      ];
    });
  }, [branchReps]);

  const greenPoint = chartData.find((d) => d.bandKey === 'Green') ?? null;
  const redPoint = chartData.find((d) => d.bandKey === 'Red') ?? null;
  const greenMonths = greenPoint?.avgTenureMonths ?? null;
  const redMonths = redPoint?.avgTenureMonths ?? null;

  const tenureRatio =
    greenMonths != null && redMonths != null && redMonths > 0
      ? Math.round((greenMonths / redMonths) * 10) / 10
      : null;

  const yMax = Math.max(3, ...chartData.map((d) => d.avgTenureMonths), 0) * 1.25;

  if (!branchName) {
    return <OwnerSelectBranchEmpty tabName="Turnover Risk" />;
  }

  return (
    <div className={PR.gapCards}>
      <div>
        <h2 className={cn('text-sn-base font-semibold tracking-[-0.02em]', PR.text)}>
          Turnover risk / retention signals
        </h2>
        <p className={cn('mt-0.5 max-w-3xl text-sn-sm', PR.dim)}>
          Early warning list for reps at {branchName}: declining engagement and readiness
          before they leave.
        </p>
      </div>

      {/* Single component: populated table OR empty: never both */}
      {sorted.length === 0 ? (
        <PeoplePanel className={cn(PR.radiusLg)}>
          <CardHeading
            icon={ShieldAlert}
            iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
            title="Turnover risk signals"
            subtitle={`${branchName} · Early warning before resignation`}
          />
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <CheckCircle2
              className="size-10 stroke-[1.4] text-[color:var(--t2)] opacity-50"
              aria-hidden
            />
            <p className={cn('mt-4 text-sn-base font-semibold', PR.text)}>
              No reps currently flagged
            </p>
            <p className={cn('mt-1.5 max-w-md text-sn-sm leading-relaxed', PR.faint)}>
              Nothing needs intervention at this branch right now: engagement and readiness
              trends are stable across all {branchReps.length} reps.
            </p>
          </div>
        </PeoplePanel>
      ) : (
        <>
          <PeoplePagedTableShell
            icon={ShieldAlert}
            iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
            title="Turnover risk signals"
            subtitle={`${branchName} · Sorted worst first by risk score · Click a row for detail`}
            scrollBody={false}
            minWidthClass="min-w-[720px]"
            columns={
              <>
                <TeamTableHeadCell>Rep</TeamTableHeadCell>
                <TeamTableHeadCell className="w-[110px]">
                  <button
                    type="button"
                    onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                    className="inline-flex items-center gap-1 uppercase tracking-[0.05em] transition-colors hover:text-[color:var(--t1)]"
                  >
                    Risk score
                    <ChevronDown
                      className={cn(
                        'size-3 stroke-[1.6] opacity-70 transition-transform',
                        sortDir === 'asc' && 'rotate-180',
                      )}
                      aria-hidden
                    />
                  </button>
                </TeamTableHeadCell>
                <TeamTableHeadCell>Contributing factors</TeamTableHeadCell>
                <TeamTableHeadCell>Suggested action</TeamTableHeadCell>
              </>
            }
            colSpan={4}
            empty="No reps currently flagged"
            page={paged.page}
            totalPages={paged.totalPages}
            totalItems={paged.totalItems}
            pageSize={paged.pageSize}
            onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
          >
            {paged.slice.map((row, i) => (
              <TeamTableDataRow
                key={row.id}
                index={i}
                onClick={() =>
                  setSelectedId((cur) => (cur === row.id ? null : row.id))
                }
                className={cn(
                  'cursor-pointer',
                  selectedId === row.id &&
                    'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s3))]',
                )}
              >
                <TeamTableCell compact className="font-medium text-[color:var(--t1)]">
                  {row.name}
                </TeamTableCell>
                <TeamTableCell compact>
                  <span
                    className={cn(
                      'text-sn-base font-bold tabular-nums',
                      riskScoreClass(row.riskScore),
                    )}
                  >
                    {row.riskScore}
                  </span>
                </TeamTableCell>
                <TeamTableCell compact>
                  <ul className="space-y-1">
                    {row.contributingFactors.slice(0, 2).map((f) => (
                      <li
                        key={f}
                        className="flex gap-2 text-sn-sm leading-snug text-[color:var(--t2)]"
                      >
                        <span
                          className="mt-[7px] size-1 shrink-0 rounded-full bg-[color:var(--a)]"
                          aria-hidden
                        />
                        {f}
                      </li>
                    ))}
                    {row.contributingFactors.length > 2 ? (
                      <li className="pl-3 text-sn-xs font-medium text-[color:var(--t2)]">
                        +{row.contributingFactors.length - 2} more
                      </li>
                    ) : null}
                  </ul>
                </TeamTableCell>
                <TeamTableCell compact className="max-w-[280px] text-sn-sm text-[color:var(--t1)]">
                  {row.suggestedAction}
                </TeamTableCell>
              </TeamTableDataRow>
            ))}
          </PeoplePagedTableShell>

          {selected ? (
            <PeoplePanel className={cn(PR.radiusLg)}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className={cn('text-sn-xs font-semibold uppercase tracking-[0.07em]', PR.faint)}>
                    Rep detail
                  </p>
                  <h3 className={cn('mt-0.5 text-sn-md font-semibold tracking-[-0.02em]', PR.text)}>
                    {selected.name}
                  </h3>
                  <p className={cn('mt-0.5 text-sn-sm', PR.dim)}>{branchName}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'text-sn-base font-bold tabular-nums',
                      riskScoreClass(selected.riskScore),
                    )}
                  >
                    {selected.riskScore}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="rounded-md p-1.5 text-[color:var(--t2)] hover:bg-[color:color-mix(in_oklab,var(--t1)_6%,transparent)] hover:text-[color:var(--t1)]"
                    aria-label="Close detail"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className={cn('mb-2 text-sn-xs font-semibold uppercase tracking-[0.06em]', PR.faint)}>
                    Contributing factors
                  </p>
                  <ul className="space-y-2">
                    {selected.contributingFactors.map((f) => (
                      <li
                        key={f}
                        className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] px-3 py-2.5 text-sn-sm text-[color:var(--t1)]"
                      >
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className={cn('mb-2 text-sn-xs font-semibold uppercase tracking-[0.06em]', PR.faint)}>
                    Suggested action
                  </p>
                  <div className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--blue)_20%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_7%,var(--s3))] px-3.5 py-3 text-sn-sm leading-snug text-[color:var(--t1)]">
                    {selected.suggestedAction}
                  </div>
                </div>
              </div>
            </PeoplePanel>
          ) : null}
        </>
      )}

      <PeoplePanel className={cn(PR.radiusLg, 'overflow-hidden p-0')}>
        <div className="border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
          <CardHeading
            icon={TrendingUp}
            iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
            title="Retention correlation"
            subtitle={`Readiness band vs average program tenure at ${branchName}.`}
          />
          <p className={cn('mt-3 text-sn-sm leading-relaxed', PR.dim)}>
            Built from Hatch enrollment tenure for the {branchReps.length} learners on this
            rooftop. Bands with no reps are omitted.
          </p>
        </div>

        {chartData.every((d) => d.avgTenureMonths <= 0) ? (
          <PeopleEmptyState
            icon={TrendingUp}
            title="Not enough readiness data yet"
            detail="Tenure correlation appears once readiness band samples are available."
          />
        ) : (
          <div className="px-5 pb-5 pt-5 sm:px-6">
            {tenureRatio != null ? (
              <PeopleHeadlineStat
                value={`${tenureRatio}×`}
                label="longer average tenure in the green band than the red band"
              />
            ) : (
              <PeopleHeadlineStat
                value={greenMonths != null ? `${greenMonths.toFixed(1)} months` : '0'}
                label="Ready band average tenure on this rooftop"
              />
            )}

            <div className={cn('mt-1 w-full', CHART_H.lg)}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={chartData}
                  margin={{ top: 40, right: 28, left: 12, bottom: 8 }}
                >
                  <defs>
                    <linearGradient id="retentionFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.26} />
                      <stop offset="55%" stopColor="var(--blue)" stopOpacity={0.08} />
                      <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  {chartData.map((d) => (
                    <ReferenceArea
                      key={`wash-${d.bandKey}`}
                      x1={d.label}
                      x2={d.label}
                      fill={d.soft}
                      strokeOpacity={0}
                      ifOverflow="visible"
                    />
                  ))}

                  <CartesianGrid
                    stroke={CHART_GRID.stroke}
                    strokeDasharray="3 6"
                    vertical={false}
                    strokeOpacity={0.7}
                  />
                  <XAxis
                    dataKey="label"
                    interval={0}
                    tickLine={false}
                    axisLine={false}
                    height={42}
                    tickMargin={4}
                    padding={{ left: 36, right: 36 }}
                    tick={(tickProps) => (
                      <BandXTick {...tickProps} chartData={chartData} />
                    )}
                  />
                  <YAxis
                    domain={[0, Math.ceil(yMax)]}
                    tickFormatter={(v) => `${v}`}
                    width={42}
                    {...CHART_AXIS}
                    axisLine={false}
                    tickLine={false}
                    tickMargin={8}
                    label={{
                      value: 'Avg tenure (mo)',
                      angle: -90,
                      position: 'insideLeft',
                      offset: 2,
                      style: {
                        fill: 'var(--t2)',
                        fontSize: 10.5,
                        fontWeight: 500,
                      },
                    }}
                  />
                  <Tooltip
                    content={<TenureTooltip />}
                    cursor={{
                      stroke: 'color-mix(in oklab, var(--t1) 18%, transparent)',
                      strokeWidth: 1.25,
                      strokeDasharray: '4 4',
                    }}
                  />
                  <Area
                    type="linear"
                    dataKey="avgTenureMonths"
                    fill="url(#retentionFill)"
                    stroke="none"
                    isAnimationActive={false}
                  />
                  <Line
                    type="linear"
                    dataKey="avgTenureMonths"
                    stroke="var(--blue)"
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    dot={(dotProps) => <BandDot {...dotProps} />}
                    activeDot={false}
                    isAnimationActive
                    animationDuration={650}
                  >
                    <LabelList
                      dataKey="display"
                      content={(p: unknown) => {
                        const props = p as {
                          x?: number;
                          y?: number;
                          value?: string | number;
                          payload?: TenurePoint;
                        };
                        return (
                          <TenureLabel
                            x={props.x}
                            y={props.y}
                            value={props.value}
                            payload={props.payload}
                          />
                        );
                      }}
                    />
                  </Line>
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-1 flex flex-wrap items-center justify-center gap-2 border-t border-[color:var(--line2)] pt-4">
              {chartData.map((b) => (
                <div
                  key={b.bandKey}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] bg-[color:var(--s4)]/45 px-2.5 py-1"
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: b.color }}
                    aria-hidden
                  />
                  <span className="text-sn-xs font-medium text-[color:var(--t2)]">
                    {b.legend}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </PeoplePanel>
    </div>
  );
}