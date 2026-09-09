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
  Filter,
  ShieldAlert,
  TrendingUp,
  Users,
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
  PeopleKpiRow,
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  PeopleComparisonStrip,
  PeopleEmptyState,
  PeopleHeadlineStat,
  PR,
} from '@/features/owner-portfolio/people-readiness/peopleUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import type {
  PeopleReadinessModel,
  TurnoverRiskRow,
} from '@/features/owner-portfolio/people-readiness/model';

type CompareMode = 'none' | 'region' | 'portfolio';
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
      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[color:var(--t1)]">
        <span
          className="size-2.5 rounded-full ring-2 ring-[color:var(--s3)]"
          style={{ background: row.color }}
          aria-hidden
        />
        {row.legend}
        <span className={cn('ml-0.5 text-[11px] font-medium', PR.faint)}>({row.label})</span>
      </p>
      <p className={cn('mt-1.5 text-[12.5px]', PR.dim)}>
        <>
          Avg tenure{' '}
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">
            {row.avgTenureMonths.toFixed(1)} mo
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

function flaggedCountForStores(
  turnover: TurnoverRiskRow[],
  storeNames: Set<string>,
) {
  return turnover.filter((t) => storeNames.has(t.store)).length;
}

function repsCountForStores(
  reps: PeopleReadinessModel['reps'],
  storeNames: Set<string>,
) {
  return reps.filter((r) => storeNames.has(r.store)).length;
}

export function TurnoverRiskTab({ model }: { model: PeopleReadinessModel }) {
  const [compareTo, setCompareTo] = useState<CompareMode>('region');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const branchName = model.activeBranch?.name ?? model.stores[0] ?? null;
  const branchMeta = useMemo(
    () => (branchName ? model.bench.find((b) => b.store === branchName) ?? null : null),
    [model.bench, branchName],
  );
  const regionName = branchMeta?.region ?? null;

  const branchReps = useMemo(() => {
    if (!branchName) return [];
    return model.reps.filter((r) => r.store === branchName);
  }, [model.reps, branchName]);

  const branchTurnover = useMemo(() => {
    if (!branchName) return [];
    return model.turnover.filter((t) => t.store === branchName);
  }, [model.turnover, branchName]);

  const branchHeadcount = Math.max(branchReps.length, 1);
  const flaggedHere = branchTurnover.length;
  const highRisk = branchTurnover.filter((t) => t.riskScore >= 70).length;

  const sorted = useMemo(() => {
    const next = [...branchTurnover].sort((a, b) =>
      sortDir === 'desc' ? b.riskScore - a.riskScore : a.riskScore - b.riskScore,
    );
    return next;
  }, [branchTurnover, sortDir]);

  const paged = usePeoplePagedRows(sorted, 8);
  const selected = selectedId ? sorted.find((r) => r.id === selectedId) ?? null : null;

  const chartData = useMemo<TenurePoint[]>(() => {
    // Only bands returned by the API with a live sample: never invent tenure.
    return BAND_CHART.flatMap((meta) => {
      const row = model.retentionCorrelation.find((r) => r.band === meta.key);
      if (!row || row.sampleSize <= 0) return [];
      const months = Math.round((row.avgTenureDays / 30) * 10) / 10;
      return [
        {
          bandKey: meta.key,
          label: meta.label,
          legend: meta.legend,
          avgTenureMonths: months,
          sampleSize: row.sampleSize,
          inferred: false,
          display: `${months.toFixed(1)} mo`,
          color: meta.color,
          soft: meta.soft,
        },
      ];
    });
  }, [model.retentionCorrelation]);

  const greenPoint = chartData.find((d) => d.bandKey === 'Green') ?? null;
  const redPoint = chartData.find((d) => d.bandKey === 'Red') ?? null;
  const greenMonths = greenPoint?.avgTenureMonths ?? null;
  const redMonths = redPoint?.avgTenureMonths ?? null;

  const tenureRatio =
    greenMonths != null && redMonths != null && redMonths > 0
      ? Math.round((greenMonths / redMonths) * 10) / 10
      : null;

  const yMax = Math.max(3, ...chartData.map((d) => d.avgTenureMonths), 0) * 1.25;

  const compareExpected = useMemo(() => {
    if (compareTo === 'none' || !branchName) return null;

    if (compareTo === 'region' && regionName) {
      const regionStores = new Set(
        model.bench.filter((b) => b.region === regionName).map((b) => b.store),
      );
      const regionReps = repsCountForStores(model.reps, regionStores);
      const regionFlagged = flaggedCountForStores(model.turnover, regionStores);
      if (regionReps <= 0) return null;
      const expected = Math.round((regionFlagged / regionReps) * branchHeadcount);
      return { label: regionName, expected, scope: 'region' as const };
    }

    if (compareTo === 'portfolio') {
      const allStores = new Set(model.stores);
      const portReps = repsCountForStores(model.reps, allStores);
      const portFlagged = flaggedCountForStores(model.turnover, allStores);
      if (portReps <= 0) return null;
      const expected = Math.round((portFlagged / portReps) * branchHeadcount);
      return { label: 'portfolio', expected, scope: 'portfolio' as const };
    }

    return null;
  }, [
    compareTo,
    branchName,
    regionName,
    model.bench,
    model.reps,
    model.turnover,
    model.stores,
    branchHeadcount,
  ]);

  if (!branchName) {
    return (
      <PeoplePanel>
        <PeopleEmptyState
          icon={ShieldAlert}
          title="No branch selected"
          detail="Check out a branch to see turnover risk signals for that rooftop."
        />
      </PeoplePanel>
    );
  }

  return (
    <div className={PR.gapCards}>
      <div>
        <h2 className={cn('text-[15px] font-semibold tracking-[-0.02em]', PR.text)}>
          Turnover risk / retention signals
        </h2>
        <p className={cn('mt-0.5 max-w-3xl text-[12.5px]', PR.dim)}>
          Early-warning list for {branchName}: declining engagement and readiness before
          resignation: plus org-wide retention correlation.
        </p>
      </div>

      <div>
        <PeopleKpiRow
          metrics={[
            {
              title: 'Flagged reps',
              value: String(flaggedHere),
              caption: `of ${branchReps.length} reps at this branch`,
              icon: Users,
              iconShell:
                flaggedHere > 0
                  ? WORKSPACE_KPI_ICON_SHELL.amber
                  : WORKSPACE_KPI_ICON_SHELL.neutral,
              valueClassName: flaggedHere > 0 ? 'text-[color:var(--a)]' : undefined,
            },
            {
              title: 'High risk',
              value: String(highRisk),
              caption: 'Risk score ≥ 70',
              icon: ShieldAlert,
              iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
              valueClassName: highRisk > 0 ? 'text-[color:var(--r)]' : undefined,
            },
            {
              title: 'Tenure lift',
              value: tenureRatio != null ? `${tenureRatio}×` : '—',
              caption: 'Ready vs at risk avg tenure',
              icon: TrendingUp,
              iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
              valueClassName: tenureRatio != null ? 'text-[color:var(--g)]' : undefined,
            },
          ]}
        />

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className={cn('text-[12px] font-medium', PR.faint)}>Compare to</span>
          <Select
            value={compareTo}
            onValueChange={(v) => setCompareTo(v as CompareMode)}
          >
            <SelectTrigger size="sm" className="min-w-[168px]">
              <Filter className="size-3.5 opacity-60" aria-hidden />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="region">Region average</SelectItem>
              <SelectItem value="portfolio">Portfolio average</SelectItem>
              <SelectItem value="none">None</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {compareTo !== 'none' && compareExpected ? (
          <PeopleComparisonStrip icon={Users}>
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">
              {flaggedHere}
            </span>{' '}
            of{' '}
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">
              {branchReps.length}
            </span>{' '}
            reps flagged here: the{' '}
            {compareExpected.scope === 'region' ? (
              <>
                <span className="font-medium text-[color:var(--t1)]">{compareExpected.label}</span>{' '}
                average
              </>
            ) : (
              'portfolio average'
            )}{' '}
            is{' '}
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">
              {compareExpected.expected}
            </span>{' '}
            flagged reps per{' '}
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">
              {branchReps.length}
            </span>
            .
          </PeopleComparisonStrip>
        ) : null}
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
            <p className={cn('mt-4 text-[15px] font-semibold', PR.text)}>
              No reps currently flagged
            </p>
            <p className={cn('mt-1.5 max-w-md text-[13px] leading-relaxed', PR.faint)}>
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
                      'text-[15px] font-bold tabular-nums',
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
                        className="flex gap-2 text-[12.5px] leading-snug text-[color:var(--t2)]"
                      >
                        <span
                          className="mt-[7px] size-1 shrink-0 rounded-full bg-[color:var(--a)]"
                          aria-hidden
                        />
                        {f}
                      </li>
                    ))}
                    {row.contributingFactors.length > 2 ? (
                      <li className="pl-3 text-[11.5px] font-medium text-[color:var(--t2)]">
                        +{row.contributingFactors.length - 2} more
                      </li>
                    ) : null}
                  </ul>
                </TeamTableCell>
                <TeamTableCell compact className="max-w-[280px] text-[12.5px] text-[color:var(--t1)]">
                  {row.suggestedAction}
                </TeamTableCell>
              </TeamTableDataRow>
            ))}
          </PeoplePagedTableShell>

          {selected ? (
            <PeoplePanel className={cn(PR.radiusLg)}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className={cn('text-[11px] font-semibold uppercase tracking-[0.07em]', PR.faint)}>
                    Rep detail
                  </p>
                  <h3 className={cn('mt-0.5 text-[16px] font-semibold tracking-[-0.02em]', PR.text)}>
                    {selected.name}
                  </h3>
                  <p className={cn('mt-0.5 text-[12.5px]', PR.dim)}>{branchName}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'text-[15px] font-bold tabular-nums',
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
                  <p className={cn('mb-2 text-[11px] font-semibold uppercase tracking-[0.06em]', PR.faint)}>
                    Contributing factors
                  </p>
                  <ul className="space-y-2">
                    {selected.contributingFactors.map((f) => (
                      <li
                        key={f}
                        className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] px-3 py-2.5 text-[13px] text-[color:var(--t1)]"
                      >
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className={cn('mb-2 text-[11px] font-semibold uppercase tracking-[0.06em]', PR.faint)}>
                    Suggested action
                  </p>
                  <div className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--blue)_20%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_7%,var(--s3))] px-3.5 py-3 text-[13px] leading-snug text-[color:var(--t1)]">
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
            subtitle="Readiness score band vs average tenure: training reduces turnover."
          />
          <p className={cn('mt-3 text-[12.5px] leading-relaxed', PR.dim)}>
            Based on organization-wide LMS program tenure (days since enrollment): this
            branch&apos;s sample size ({branchReps.length} reps) is too small on its own to show a
            reliable trend.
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
                valueClassName="text-[color:var(--g)]"
              />
            ) : (
              <PeopleHeadlineStat
                value={greenMonths != null ? `${greenMonths.toFixed(1)} mo` : '—'}
                label="Ready-band average tenure (org-wide)"
                valueClassName="text-[color:var(--g)]"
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
                  <span className="text-[11.5px] font-medium text-[color:var(--t2)]">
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