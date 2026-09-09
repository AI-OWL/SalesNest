'use client';

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ChevronDown, GitCompareArrows, MapPin, ShieldCheck, Users } from 'lucide-react';
import {
  CardHeading,
  CHART_AXIS,
  CHART_GRID,
  ChartTooltip,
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
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  PeopleAvatarStack,
  PeopleEmptyState,
  PeopleSegmentedBar,
  PR,
} from '@/features/owner-portfolio/people-readiness/peopleUi';
import { cn } from '@/lib/utils';
import type {
  DistributionBucket,
  GroupByMode,
  PeopleReadinessModel,
  ReadinessBand,
  RepReadinessRow,
} from '@/features/owner-portfolio/people-readiness/model';

const BAND = {
  green: { label: 'Ready', tone: 'green' as const },
  yellow: { label: 'Watch', tone: 'amber' as const },
  red: { label: 'At risk', tone: 'red' as const },
} as const;

type RowStatus = 'healthy' | 'watch' | 'risk';

/** Single source for bar segments, dominant non-green %, and status chip. */
function rowMetrics(b: DistributionBucket) {
  const segments = [
    { key: 'g', pct: b.greenPct, color: 'var(--g)', count: b.green },
    { key: 'y', pct: b.yellowPct, color: 'var(--a)', count: b.yellow },
    { key: 'r', pct: b.redPct, color: 'var(--r)', count: b.red },
  ] as const;

  const status: RowStatus =
    b.red > 0 || b.redPct > 0 ? 'risk' : b.yellow > 0 || b.yellowPct > 0 ? 'watch' : 'healthy';

  const dominantNonGreen =
    status === 'risk'
      ? { pct: b.redPct, label: 'at risk' }
      : status === 'watch'
        ? { pct: b.yellowPct, label: 'watch' }
        : { pct: 0, label: 'ready' };

  return { segments, status, dominantNonGreen };
}

const STATUS_CHIP: Record<
  RowStatus,
  { label: string; className: string; dot: string }
> = {
  healthy: {
    label: 'Healthy',
    className:
      'bg-[color:color-mix(in_oklab,var(--g)_10%,transparent)] text-[color:var(--g)]',
    dot: 'bg-[color:var(--g)]',
  },
  watch: {
    label: 'Watch',
    className:
      'bg-[color:color-mix(in_oklab,var(--a)_10%,transparent)] text-[color:var(--a)]',
    dot: 'bg-[color:var(--a)]',
  },
  risk: {
    label: 'Risk',
    className:
      'bg-[color:color-mix(in_oklab,var(--r)_10%,transparent)] text-[color:var(--r)]',
    dot: 'bg-[color:var(--r)]',
  },
};

function tenureLabel(days: number) {
  if (days < 60) return `${days}d in program`;
  return `${Math.round(days / 30)} mo in program`;
}

type Drill = { bucket: string | null; band: ReadinessBand };

function buildDetailReps(
  model: PeopleReadinessModel,
  drill: Drill,
  storeFilter: string,
  groupBy: GroupByMode,
): RepReadinessRow[] {
  let rows = model.reps;
  if (storeFilter !== 'all') rows = rows.filter((r) => r.store === storeFilter);
  if (drill.bucket) {
    rows = rows.filter((r) => (groupBy === 'store' ? r.store : r.region) === drill.bucket);
  }
  rows = rows.filter((r) => r.band === drill.band);

  const named = rows
    .filter((r) => r.source === 'signal')
    .sort((a, b) => a.name.localeCompare(b.name));

  const estimateMap = new Map<string, RepReadinessRow & { count: number }>();
  for (const r of rows.filter((x) => x.source === 'estimate')) {
    const key = `${r.store}::${r.band}`;
    const cur = estimateMap.get(key);
    if (cur) {
      cur.count += 1;
      cur.tenureDays = Math.round((cur.tenureDays + r.tenureDays) / 2);
    } else {
      estimateMap.set(key, { ...r, id: `summary-${key}`, name: `Est. capacity`, count: 1 });
    }
  }
  const summaries = [...estimateMap.values()].map((r) => ({
    ...r,
    name: `${r.count} est. ${BAND[r.band].label.toLowerCase()} · ${r.store}`,
  }));

  return [...named, ...summaries];
}

function sortWorstFirst(a: DistributionBucket, b: DistributionBucket) {
  return b.redPct - a.redPct || b.yellowPct - a.yellowPct || a.label.localeCompare(b.label);
}

function StatusChip({ status }: { status: RowStatus }) {
  const meta = STATUS_CHIP[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold',
        meta.className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden />
      {meta.label}
    </span>
  );
}

function CurrentBranchMixPanel({
  branchName,
  bucket,
  onBandClick,
  selectedBand,
}: {
  branchName: string;
  bucket: DistributionBucket;
  onBandClick: (band: ReadinessBand) => void;
  selectedBand: ReadinessBand | null;
}) {
  const { status } = rowMetrics(bucket);

  const pieData = (
    [
      { band: 'green' as const, name: BAND.green.label, value: bucket.green, pct: bucket.greenPct, color: 'var(--g)' },
      { band: 'yellow' as const, name: BAND.yellow.label, value: bucket.yellow, pct: bucket.yellowPct, color: 'var(--a)' },
      { band: 'red' as const, name: BAND.red.label, value: bucket.red, pct: bucket.redPct, color: 'var(--r)' },
    ] as const
  ).filter((d) => d.value > 0);

  return (
    <PeoplePanel className="h-full">
      <CardHeading
        icon={MapPin}
        iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
        title="Branch mix"
        subtitle={`${branchName} · ${bucket.total} reps`}
        action={<StatusChip status={status} />}
      />
      <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <div className="relative h-[168px] w-[168px] shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={pieData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={52}
                outerRadius={74}
                paddingAngle={2}
                strokeWidth={0}
                cursor="pointer"
                onClick={(_, index) => {
                  const slice = pieData[index];
                  if (slice) onBandClick(slice.band);
                }}
              >
                {pieData.map((d) => (
                  <Cell
                    key={d.band}
                    fill={d.color}
                    opacity={selectedBand && selectedBand !== d.band ? 0.45 : 1}
                    stroke={selectedBand === d.band ? 'var(--blue)' : 'transparent'}
                    strokeWidth={selectedBand === d.band ? 2 : 0}
                  />
                ))}
              </Pie>
              <Tooltip
                cursor={false}
                formatter={(value, name) => {
                  const n = typeof value === 'number' ? value : Number(value);
                  const slice = pieData.find((d) => d.name === name);
                  return [`${n} · ${slice?.pct ?? 0}%`, String(name)];
                }}
                contentStyle={{
                  background: 'var(--s3)',
                  border: '1px solid var(--line2)',
                  borderRadius: 8,
                  fontSize: 12,
                  color: 'var(--t1)',
                }}
                itemStyle={{ color: 'var(--t1)' }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <p className="text-[22px] font-bold tabular-nums leading-none tracking-[-0.03em] text-[color:var(--t1)]">
              {bucket.total}
            </p>
            <p className={cn('mt-1 text-[11px] font-semibold uppercase tracking-[0.06em]', PR.faint)}>
              reps
            </p>
          </div>
        </div>

        <div className="w-full min-w-0 flex-1 space-y-2">
          {(
            [
              { band: 'green' as const, pct: bucket.greenPct, count: bucket.green, color: 'var(--g)' },
              { band: 'yellow' as const, pct: bucket.yellowPct, count: bucket.yellow, color: 'var(--a)' },
              { band: 'red' as const, pct: bucket.redPct, count: bucket.red, color: 'var(--r)' },
            ] as const
          ).map((item) => (
            <button
              key={item.band}
              type="button"
              onClick={() => onBandClick(item.band)}
              aria-pressed={selectedBand === item.band}
              className={cn(
                'flex w-full items-center gap-3 rounded-[10px] border px-3 py-2.5 text-left transition-colors',
                'border-[color:color-mix(in_oklab,var(--t1)_8%,transparent)]',
                'hover:bg-[color:color-mix(in_oklab,var(--t1)_4%,var(--s3))]',
                selectedBand === item.band &&
                  'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s3))]',
              )}
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: item.color }}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[color:var(--t1)]">{BAND[item.band].label}</p>
                <p className={cn('text-[12px]', PR.faint)}>
                  {item.count} rep{item.count === 1 ? '' : 's'}
                </p>
              </div>
              <p
                className="text-[16px] font-bold tabular-nums tracking-[-0.02em]"
                style={{ color: item.color }}
              >
                {item.pct}%
              </p>
            </button>
          ))}
        </div>
      </div>
    </PeoplePanel>
  );
}

function BranchVsPortfolioPanel({
  branchName,
  bucket,
  portfolio,
}: {
  branchName: string;
  bucket: DistributionBucket;
  portfolio: { greenPct: number; yellowPct: number; redPct: number };
}) {
  const chartData = [
    {
      band: 'Ready',
      branch: bucket.greenPct,
      portfolio: portfolio.greenPct,
      fill: 'var(--g)',
    },
    {
      band: 'Watch',
      branch: bucket.yellowPct,
      portfolio: portfolio.yellowPct,
      fill: 'var(--a)',
    },
    {
      band: 'At risk',
      branch: bucket.redPct,
      portfolio: portfolio.redPct,
      fill: 'var(--r)',
    },
  ];

  const riskDelta = bucket.redPct - portfolio.redPct;
  const readyDelta = bucket.greenPct - portfolio.greenPct;

  return (
    <PeoplePanel className="h-full">
      <CardHeading
        icon={GitCompareArrows}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title="Branch vs portfolio"
        subtitle={`How ${branchName} compares to the full group mix`}
      />
      <div className="mt-4 h-[200px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
            barCategoryGap="28%"
            barGap={4}
          >
            <CartesianGrid {...CHART_GRID} horizontal={false} />
            <XAxis
              type="number"
              domain={[0, 100]}
              tickFormatter={(v) => `${v}%`}
              {...CHART_AXIS}
            />
            <YAxis type="category" dataKey="band" width={58} {...CHART_AXIS} />
            <Tooltip
              cursor={false}
              content={<ChartTooltip suffix="%" />}
            />
            <Legend
              verticalAlign="top"
              align="right"
              height={28}
              wrapperStyle={{ fontSize: 12, color: 'var(--t2)' }}
            />
            <Bar
              dataKey="branch"
              name="This branch"
              radius={[0, 4, 4, 0]}
              barSize={12}
              fill="var(--blue)"
              activeBar={false}
            >
              {chartData.map((d) => (
                <Cell key={d.band} fill={d.fill} />
              ))}
            </Bar>
            <Bar
              dataKey="portfolio"
              name="Portfolio"
              radius={[0, 4, 4, 0]}
              barSize={12}
              fill="color-mix(in oklab, var(--t1) 22%, transparent)"
              activeBar={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div
          className={cn(
            'rounded-[10px] border px-3 py-2.5',
            'border-[color:color-mix(in_oklab,var(--t1)_8%,transparent)]',
          )}
        >
          <p className={cn('text-[11px] font-semibold uppercase tracking-[0.05em]', PR.faint)}>
            Ready vs group
          </p>
          <p
            className={cn(
              'mt-1 text-[18px] font-bold tabular-nums tracking-[-0.02em]',
              readyDelta >= 0 ? 'text-[color:var(--g)]' : 'text-[color:var(--a)]',
            )}
          >
            {readyDelta > 0 ? '+' : ''}
            {readyDelta} pts
          </p>
        </div>
        <div
          className={cn(
            'rounded-[10px] border px-3 py-2.5',
            'border-[color:color-mix(in_oklab,var(--t1)_8%,transparent)]',
          )}
        >
          <p className={cn('text-[11px] font-semibold uppercase tracking-[0.05em]', PR.faint)}>
            At risk vs group
          </p>
          <p
            className={cn(
              'mt-1 text-[18px] font-bold tabular-nums tracking-[-0.02em]',
              riskDelta > 0 ? 'text-[color:var(--r)]' : 'text-[color:var(--g)]',
            )}
          >
            {riskDelta > 0 ? '+' : ''}
            {riskDelta} pts
          </p>
        </div>
      </div>
    </PeoplePanel>
  );
}

function CurrentBranchSection({
  branchName,
  bucket,
  portfolio,
  onBandClick,
  selectedBand,
}: {
  branchName: string;
  bucket: DistributionBucket | null;
  portfolio: { greenPct: number; yellowPct: number; redPct: number };
  onBandClick: (band: ReadinessBand) => void;
  selectedBand: ReadinessBand | null;
}) {
  if (!bucket || bucket.total === 0) {
    return (
      <PeoplePanel>
        <CardHeading
          icon={MapPin}
          iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
          title={branchName}
          subtitle="No readiness mix for the branch currently checked out."
        />
        <PeopleEmptyState
          icon={Users}
          title="No distribution yet"
          detail="Rep readiness for this branch will appear once signals are available."
        />
      </PeoplePanel>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <CurrentBranchMixPanel
        branchName={branchName}
        bucket={bucket}
        onBandClick={onBandClick}
        selectedBand={selectedBand}
      />
      <BranchVsPortfolioPanel
        branchName={branchName}
        bucket={bucket}
        portfolio={portfolio}
      />
    </div>
  );
}

function StoreDistributionTable({
  rows,
  groupBy,
  selectedKey,
  onRowActivate,
}: {
  rows: DistributionBucket[];
  groupBy: GroupByMode;
  selectedKey: string | null;
  onRowActivate: (bucket: DistributionBucket) => void;
}) {
  const [statusSortDesc, setStatusSortDesc] = useState(true);

  const sorted = useMemo(() => {
    const next = [...rows].sort(sortWorstFirst);
    if (!statusSortDesc) next.reverse();
    return next;
  }, [rows, statusSortDesc]);

  const paged = usePeoplePagedRows(sorted);
  const entity = groupBy === 'store' ? 'Store' : 'Region';

  return (
    <PeoplePagedTableShell
      icon={Users}
      iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
      title={`${entity} readiness`}
      subtitle="Worst first by at risk %, then watch %: scan for outliers."
      columns={
        <>
          <TeamTableHeadCell className="w-10">#</TeamTableHeadCell>
          <TeamTableHeadCell>{entity}</TeamTableHeadCell>
          <TeamTableHeadCell className="w-[72px] text-right">Reps</TeamTableHeadCell>
          <TeamTableHeadCell className="min-w-[180px]">Distribution</TeamTableHeadCell>
          <TeamTableHeadCell className="w-[110px]">
            <button
              type="button"
              onClick={() => setStatusSortDesc((v) => !v)}
              className="inline-flex items-center gap-1 uppercase tracking-[0.05em] transition-colors hover:text-[color:var(--t1)]"
            >
              Status
              <ChevronDown
                className={cn(
                  'size-3 stroke-[1.6] opacity-70 transition-transform',
                  !statusSortDesc && 'rotate-180',
                )}
                aria-hidden
              />
            </button>
          </TeamTableHeadCell>
        </>
      }
      colSpan={5}
      empty="No distribution data yet. Add stores or clear filters to see readiness mix."
      emptyContent={
        <PeopleEmptyState
          icon={Users}
          title="No distribution data yet"
          detail="Add stores or clear filters to see readiness mix across the portfolio."
        />
      }
      page={paged.page}
      totalPages={paged.totalPages}
      totalItems={paged.totalItems}
      pageSize={paged.pageSize}
      onPageChange={paged.setPage}
      minWidthClass="min-w-[560px]"
    >
      {paged.slice.map((b, i) => {
        const rank = sorted.indexOf(b) + 1;
        const { segments, status, dominantNonGreen } = rowMetrics(b);
        const selected = selectedKey === b.key;
        return (
          <TeamTableDataRow
            key={b.key}
            index={i}
            onClick={() => onRowActivate(b)}
            className={cn(
              'cursor-pointer',
              selected && 'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s3))]',
            )}
          >
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {rank}
            </TeamTableCell>
            <TeamTableCell compact className="font-medium">
              {b.label}
            </TeamTableCell>
            <TeamTableCell compact className="text-right tabular-nums text-[color:var(--t2)]">
              {b.total}
            </TeamTableCell>
            <TeamTableCell compact>
              <div className="flex items-center gap-2.5">
                <PeopleSegmentedBar
                  className="h-[6px] min-w-[96px] flex-1"
                  segments={segments.map((s) => ({
                    key: s.key,
                    pct: s.pct,
                    color: s.color,
                  }))}
                />
                <span
                  className={cn(
                    'w-14 shrink-0 text-right text-[12px] font-semibold tabular-nums',
                    status === 'risk' && 'text-[color:var(--r)]',
                    status === 'watch' && 'text-[color:var(--a)]',
                    status === 'healthy' && 'text-[color:var(--g)]',
                  )}
                >
                  {status === 'healthy' ? '100%' : `${dominantNonGreen.pct}%`}
                </span>
              </div>
            </TeamTableCell>
            <TeamTableCell compact>
              <StatusChip status={status} />
            </TeamTableCell>
          </TeamTableDataRow>
        );
      })}
    </PeoplePagedTableShell>
  );
}

export function RepReadinessDistributionTab({ model }: { model: PeopleReadinessModel }) {
  const [groupBy, setGroupBy] = useState<GroupByMode>('store');
  const [storeFilter, setStoreFilter] = useState('all');
  const [drill, setDrill] = useState<Drill | null>(null);

  const buckets = groupBy === 'store' ? model.distributionByStore : model.distributionByRegion;
  const singleStore = storeFilter !== 'all';

  const activeBranchName = model.activeBranch?.name ?? null;

  /** Store filter wins; otherwise the checked-out branch. */
  const focusStoreName = singleStore ? storeFilter : activeBranchName;
  const focusBucket = useMemo(() => {
    if (!focusStoreName) return null;
    return (
      model.distributionByStore.find(
        (b) => b.key === focusStoreName || b.label === focusStoreName,
      ) ?? null
    );
  }, [model.distributionByStore, focusStoreName]);

  const rankedBuckets = useMemo(
    () => [...buckets].sort(sortWorstFirst),
    [buckets],
  );

  const mix = useMemo(() => {
    if (focusBucket) {
      return {
        green: focusBucket.green,
        yellow: focusBucket.yellow,
        red: focusBucket.red,
        total: focusBucket.total,
        greenPct: focusBucket.greenPct,
        yellowPct: focusBucket.yellowPct,
        redPct: focusBucket.redPct,
      };
    }
    const total = Math.max(model.portfolioMix.total, 1);
    return {
      green: model.portfolioMix.green,
      yellow: model.portfolioMix.yellow,
      red: model.portfolioMix.red,
      total: model.portfolioMix.total,
      greenPct: Math.round((model.portfolioMix.green / total) * 100),
      yellowPct: Math.round((model.portfolioMix.yellow / total) * 100),
      redPct: Math.round((model.portfolioMix.red / total) * 100),
    };
  }, [focusBucket, model.portfolioMix]);

  const portfolioPct = useMemo(() => {
    const total = Math.max(model.portfolioMix.total, 1);
    return {
      greenPct: Math.round((model.portfolioMix.green / total) * 100),
      yellowPct: Math.round((model.portfolioMix.yellow / total) * 100),
      redPct: Math.round((model.portfolioMix.red / total) * 100),
    };
  }, [model.portfolioMix]);

  const detailReps = useMemo(
    () => (drill ? buildDetailReps(model, drill, storeFilter, groupBy) : []),
    [model, drill, storeFilter, groupBy],
  );

  const kpiBucketKey = focusBucket?.key ?? null;

  function openBand(band: ReadinessBand, bucket: string | null) {
    setDrill((prev) =>
      prev && prev.bucket === bucket && prev.band === band ? null : { bucket, band },
    );
  }

  function activateStoreRow(b: DistributionBucket) {
    const { status } = rowMetrics(b);
    const band: ReadinessBand =
      status === 'risk' ? 'red' : status === 'watch' ? 'yellow' : 'green';
    openBand(band, b.key);
  }

  const focusSubtitle = singleStore
    ? `Filtered to ${storeFilter}`
    : activeBranchName
      ? `Checked-out branch · ${activeBranchName}`
      : 'Portfolio-wide';

  return (
    <div className={cn('relative', PR.gapCards)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={cn('text-[15px] font-semibold tracking-[-0.02em]', PR.text)}>
            Rep readiness distribution
          </h2>
          <p className={cn('mt-0.5 text-[12.5px]', PR.dim)}>
            {focusSubtitle}: then store outliers worst-first.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Group by"
            className={cn('inline-flex gap-0.5 border p-0.5', PR.panel2, PR.hairline, PR.radiusSm)}
          >
            {(
              [
                { id: 'store' as const, label: 'By store' },
                { id: 'region' as const, label: 'By region' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={groupBy === opt.id}
                onClick={() => {
                  setGroupBy(opt.id);
                  setDrill(null);
                }}
                className={cn(
                  'rounded-[5px] px-3 py-1.5 text-[12px] font-semibold',
                  groupBy === opt.id
                    ? 'bg-[color:var(--blue)] text-white shadow-[0_2px_8px_color-mix(in_oklab,var(--blue)_30%,transparent)]'
                    : cn(PR.dim, 'hover:text-[color:var(--t1)]'),
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <Select
            value={storeFilter}
            onValueChange={(v) => {
              setStoreFilter(v);
              setDrill(null);
            }}
          >
            <SelectTrigger size="sm" className="min-w-[168px]">
              <SelectValue placeholder="All stores" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All stores</SelectItem>
              {model.stores.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Ready',
            value: `${mix.greenPct}%`,
            caption: `${mix.green} of ${mix.total} reps`,
            icon: ShieldCheck,
            iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
            valueClassName: 'text-[color:var(--g)]',
            onClick: () => openBand('green', kpiBucketKey),
            selected: drill?.bucket === kpiBucketKey && drill?.band === 'green',
          },
          {
            title: 'Watch',
            value: `${mix.yellowPct}%`,
            caption: `${mix.yellow} of ${mix.total} reps`,
            icon: Users,
            iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
            valueClassName: 'text-[color:var(--a)]',
            onClick: () => openBand('yellow', kpiBucketKey),
            selected: drill?.bucket === kpiBucketKey && drill?.band === 'yellow',
          },
          {
            title: 'At risk',
            value: `${mix.redPct}%`,
            caption: `${mix.red} of ${mix.total} reps`,
            icon: AlertTriangle,
            iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
            valueClassName: mix.redPct > 0 ? 'text-[color:var(--r)]' : undefined,
            onClick: () => openBand('red', kpiBucketKey),
            selected: drill?.bucket === kpiBucketKey && drill?.band === 'red',
          },
        ]}
      />

      {focusStoreName ? (
        <CurrentBranchSection
          branchName={focusStoreName}
          bucket={focusBucket}
          portfolio={portfolioPct}
          selectedBand={
            drill &&
            (drill.bucket === focusStoreName || drill.bucket === focusBucket?.key)
              ? drill.band
              : null
          }
          onBandClick={(band) => openBand(band, focusBucket?.key ?? focusStoreName)}
        />
      ) : null}

      <StoreDistributionTable
        rows={rankedBuckets}
        groupBy={groupBy}
        selectedKey={drill?.bucket ?? null}
        onRowActivate={activateStoreRow}
      />

      {drill ? (
        <div className="drilldown overflow-hidden rounded-[11px] border border-[color:var(--line2)] bg-[color:var(--s3)]">
          <div className="flex items-center justify-between gap-3 border-b border-[color:var(--line2)] px-6 py-3.5">
            <div>
              <p className={cn('text-[11px] font-semibold uppercase tracking-[0.07em]', PR.faint)}>
                Drill-down
              </p>
              <p className={cn('mt-0.5 text-[14px] font-semibold', PR.text)}>
                {BAND[drill.band].label}
                {drill.bucket ? ` · ${drill.bucket}` : ' · Portfolio'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDrill(null)}
              className="text-[12.5px] font-semibold text-[color:var(--blue)]"
            >
              Close
            </button>
          </div>
          <div className="max-h-[320px] overflow-y-auto">
            {detailReps.length === 0 ? (
              <PeopleEmptyState
                icon={Users}
                title="No reps currently flagged in this band"
                detail="Nothing needs intervention for this slice right now."
              />
            ) : (
              <ul>
                {detailReps.slice(0, 24).map((rep) => (
                  <li
                    key={rep.id}
                    className="flex items-start justify-between gap-3 border-b border-[color:var(--line2)] px-6 py-3 last:border-0"
                  >
                    <div className="min-w-0">
                      <p className={cn('truncate text-[13px] font-semibold', PR.text)}>{rep.name}</p>
                      <p className={cn('mt-0.5 truncate text-[12px]', PR.faint)}>
                        {rep.store} · {tenureLabel(rep.tenureDays)}
                        {rep.weakObjectionCategories.length
                          ? ` · Weak on ${rep.weakObjectionCategories[0]}`
                          : ''}
                      </p>
                    </div>
                    <PeopleAvatarStack names={[rep.name]} max={1} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
