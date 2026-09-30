'use client';

import { useMemo, useState } from 'react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { MapPin, Users } from 'lucide-react';
import {
  CardHeading,
} from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { OwnerSelectBranchEmpty } from '@/features/owner-portfolio/branch';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { PeopleEmptyState, PR } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { cn } from '@/lib/utils';
import type {
  DistributionBucket,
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
  if (days < 60) return `${days} days in program`;
  const months = Math.round(days / 30);
  return `${months} ${months === 1 ? 'month' : 'months'} in program`;
}

type Drill = { band: ReadinessBand };

function BranchRepsRoster({
  branchName,
  reps,
  selectedBand,
}: {
  branchName: string;
  reps: RepReadinessRow[];
  selectedBand: ReadinessBand | null;
}) {
  const visible = useMemo(() => {
    const rows = selectedBand ? reps.filter((r) => r.band === selectedBand) : reps;
    return [...rows].sort((a, b) => {
      const order = { red: 0, yellow: 1, green: 2 };
      return order[a.band] - order[b.band] || a.name.localeCompare(b.name);
    });
  }, [reps, selectedBand]);

  const paged = usePeoplePagedRows(visible);

  return (
    <PeoplePagedTableShell
      icon={Users}
      iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
      title={`Reps at ${branchName}`}
      subtitle={
        selectedBand
          ? `${BAND[selectedBand].label} · ${visible.length} of ${reps.length}`
          : `${reps.length} learners on this rooftop`
      }
      columns={
        <>
          <TeamTableHeadCell>Rep</TeamTableHeadCell>
          <TeamTableHeadCell className="w-[100px]">Band</TeamTableHeadCell>
          <TeamTableHeadCell>Focus</TeamTableHeadCell>
          <TeamTableHeadCell className="w-[88px] text-right">Quiz</TeamTableHeadCell>
        </>
      }
      colSpan={4}
      empty="No reps in this slice."
      emptyContent={
        <PeopleEmptyState
          icon={Users}
          title="No reps on this rooftop yet"
          detail="Hatch enrollments for this branch will show here once they land."
        />
      }
      page={paged.page}
      totalPages={paged.totalPages}
      totalItems={paged.totalItems}
      pageSize={paged.pageSize}
      onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
      minWidthClass="min-w-[560px]"
    >
      {paged.slice.map((rep, i) => (
        <TeamTableDataRow key={rep.id} index={i}>
          <TeamTableCell compact>
            <p className="font-medium text-[color:var(--t1)]">{rep.name}</p>
            <p className={cn('mt-0.5 text-sn-xs', PR.faint)}>{tenureLabel(rep.tenureDays)}</p>
          </TeamTableCell>
          <TeamTableCell compact>
            <StatusChip
              status={
                rep.band === 'red' ? 'risk' : rep.band === 'yellow' ? 'watch' : 'healthy'
              }
            />
          </TeamTableCell>
          <TeamTableCell compact className="text-[color:var(--t2)]">
            {[rep.pinpointer, rep.weakObjectionCategories[0]].filter(Boolean).join(' · ') || '0'}
          </TeamTableCell>
          <TeamTableCell compact className="text-right tabular-nums text-[color:var(--t2)]">
            {rep.quizScore != null ? String(rep.quizScore) : '0'}
          </TeamTableCell>
        </TeamTableDataRow>
      ))}
    </PeoplePagedTableShell>
  );
}

function CurrentBranchSection({
  branchName,
  bucket,
  onBandClick,
  selectedBand,
}: {
  branchName: string;
  bucket: DistributionBucket | null;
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
          subtitle="No readiness mix for this rooftop yet."
        />
        <PeopleEmptyState
          icon={Users}
          title="No distribution yet"
          detail="Rep readiness for this branch will appear once Hatch has enrollments."
        />
      </PeoplePanel>
    );
  }

  return (
    <CurrentBranchMixPanel
      branchName={branchName}
      bucket={bucket}
      onBandClick={onBandClick}
      selectedBand={selectedBand}
    />
  );
}

function StatusChip({ status }: { status: RowStatus }) {
  const meta = STATUS_CHIP[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sn-xs font-bold',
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
            <p className="text-sn-xl font-bold tabular-nums leading-none tracking-[-0.03em] text-[color:var(--t1)]">
              {bucket.total}
            </p>
            <p className={cn('mt-1 text-sn-xs font-semibold uppercase tracking-[0.06em]', PR.faint)}>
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
                <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{BAND[item.band].label}</p>
                <p className={cn('text-sn-xs', PR.faint)}>
                  {item.count} rep{item.count === 1 ? '' : 's'}
                </p>
              </div>
              <p
                className="text-sn-md font-bold tabular-nums tracking-[-0.02em]"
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


export function RepReadinessDistributionTab({ model }: { model: PeopleReadinessModel }) {
  const [drill, setDrill] = useState<Drill | null>(null);

  const activeBranchName = model.activeBranch?.name ?? null;
  const focusStoreName = activeBranchName;
  const focusBucket = useMemo(() => {
    if (!focusStoreName) return null;
    return (
      model.distributionByStore.find(
        (b) => b.key === focusStoreName || b.label === focusStoreName,
      ) ?? null
    );
  }, [model.distributionByStore, focusStoreName]);

  const branchReps = useMemo(() => {
    if (!activeBranchName) return [];
    return model.reps.filter((r) => r.store === activeBranchName);
  }, [model.reps, activeBranchName]);

  function openBand(band: ReadinessBand) {
    setDrill((prev) => (prev && prev.band === band ? null : { band }));
  }

  if (!activeBranchName) {
    return <OwnerSelectBranchEmpty tabName="Rep Readiness" />;
  }

  return (
    <div className={cn('relative', PR.gapCards)}>
      <div>
        <h2 className={cn('text-sn-base font-semibold tracking-normal', PR.text)}>
          Rep readiness
        </h2>
        <p className={cn('mt-0.5 text-sn-sm', PR.dim)}>
          Learners at {activeBranchName}. Tap a band to filter the roster.
        </p>
      </div>

      <CurrentBranchSection
        branchName={activeBranchName}
        bucket={focusBucket}
        selectedBand={drill?.band ?? null}
        onBandClick={openBand}
      />

      <BranchRepsRoster
        branchName={activeBranchName}
        reps={branchReps}
        selectedBand={drill?.band ?? null}
      />
    </div>
  );
}
