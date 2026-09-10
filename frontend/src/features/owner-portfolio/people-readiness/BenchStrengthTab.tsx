'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Map as MapIcon,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import {
  PeopleKpiRow,
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  PeopleEmptyState,
  PeopleFilterChip,
  PeopleSegmentedBar,
  PR,
} from '@/features/owner-portfolio/people-readiness/peopleUi';
import { CoverageMapPanel } from '@/features/owner-portfolio/people-readiness/CoverageMapPanel';
import {
  CompareWithOtherBranches,
  OwnerSelectBranchEmpty,
} from '@/features/owner-portfolio/branch';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import type {
  BenchSeverity,
  BenchStrengthRow,
  PeopleReadinessModel,
} from '@/features/owner-portfolio/people-readiness/model';
import { severityRank } from '@/features/owner-portfolio/people-readiness/model';

type RiskFilter = 'all' | 'critical' | 'high' | 'ok';
type SortKey = 'rank' | 'store' | 'backup' | 'gap' | 'severity' | 'reps';
type SortDir = 'asc' | 'desc';

const PAGE_SIZE = 10;

const SEVERITY_META: Record<
  BenchSeverity,
  {
    badge: string;
    chipClass: string;
    dot: string;
    rail: string;
  }
> = {
  critical: {
    badge: 'Critical',
    chipClass:
      'bg-[color:color-mix(in_oklab,var(--r)_10%,transparent)] text-[color:var(--r)]',
    dot: 'bg-[color:var(--r)]',
    rail: 'bg-[color:var(--r)]',
  },
  high: {
    badge: 'High',
    chipClass:
      'bg-[color:color-mix(in_oklab,var(--a)_10%,transparent)] text-[color:var(--a)]',
    dot: 'bg-[color:var(--a)]',
    rail: 'bg-[color:var(--a)]',
  },
  ok: {
    badge: 'Covered',
    chipClass:
      'bg-[color:color-mix(in_oklab,var(--g)_10%,transparent)] text-[color:var(--g)]',
    dot: 'bg-[color:var(--g)]',
    rail: 'bg-[color:var(--g)]',
  },
};

function SeverityChip({ severity }: { severity: BenchSeverity }) {
  const meta = SEVERITY_META[severity];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold',
        meta.chipClass,
      )}
    >
      <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden />
      {meta.badge}
    </span>
  );
}

function gapToneClass(days: number) {
  if (days > 21) return 'text-[color:var(--r)]';
  if (days >= 14) return 'text-[color:var(--a)]';
  return 'text-[color:var(--t1)]';
}

function backupToneClass(count: number) {
  if (count <= 0) return 'text-[color:var(--r)]';
  if (count === 1) return 'text-[color:var(--a)]';
  return 'text-[color:var(--g)]';
}

function formatKeyReps(row: BenchStrengthRow) {
  if (!row.keyReps.length) return { primary: '—', more: null as string | null };
  const first = row.keyReps[0]!;
  return {
    primary: first.name,
    more:
      row.keyReps.length > 1
        ? `${first.role} · +${row.keyReps.length - 1} more`
        : first.role,
  };
}

function sortCoverageWorstFirst(a: BenchStrengthRow, b: BenchStrengthRow) {
  return (
    severityRank(a.severity) - severityRank(b.severity) ||
    b.coverageGapDays - a.coverageGapDays ||
    a.store.localeCompare(b.store)
  );
}

function compareRows(a: BenchStrengthRow, b: BenchStrengthRow, key: SortKey, dir: SortDir) {
  const mul = dir === 'asc' ? 1 : -1;
  let cmp = 0;
  switch (key) {
    case 'store':
      cmp = a.store.localeCompare(b.store);
      break;
    case 'backup':
      cmp = a.backupReadyCount - b.backupReadyCount;
      break;
    case 'gap':
      cmp = a.coverageGapDays - b.coverageGapDays;
      break;
    case 'reps':
      cmp = (a.keyReps[0]?.name ?? '').localeCompare(b.keyReps[0]?.name ?? '');
      break;
    case 'rank':
    case 'severity':
    default:
      cmp = sortCoverageWorstFirst(a, b);
      break;
  }
  if (cmp === 0 && key !== 'rank' && key !== 'severity') cmp = a.store.localeCompare(b.store);
  return key === 'rank' || key === 'severity' ? (dir === 'asc' ? cmp : -cmp) : cmp * mul;
}

function SortableHead({
  label,
  active,
  dir,
  onClick,
  className,
  align = 'left',
}: {
  label: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
  className?: string;
  align?: 'left' | 'right';
}) {
  return (
    <TeamTableHeadCell className={className}>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          'inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]',
          align === 'right' && 'w-full justify-end',
          active && 'text-[color:var(--t1)]',
        )}
      >
        {label}
        {active ? (
          dir === 'asc' ? (
            <ArrowUp className="size-3 opacity-70" aria-hidden />
          ) : (
            <ArrowDown className="size-3 opacity-70" aria-hidden />
          )
        ) : null}
      </button>
    </TeamTableHeadCell>
  );
}

function BackupMeter({ count }: { count: number }) {
  const filled = Math.min(3, count);
  return (
    <div className="flex items-center gap-2">
      <span className={cn('w-6 text-[13px] font-semibold tabular-nums', backupToneClass(count))}>
        {count >= 3 ? '3+' : count}
      </span>
      <div className="flex gap-0.5" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={cn(
              'h-1.5 w-3 rounded-sm',
              i < filled
                ? count <= 0
                  ? 'bg-[color:var(--r)]'
                  : count === 1
                    ? 'bg-[color:var(--a)]'
                    : 'bg-[color:var(--g)]'
                : 'bg-[color:var(--s4)]',
            )}
          />
        ))}
      </div>
      <span className="text-[12px] text-[color:var(--t2)]">
        {count <= 0 ? 'None' : count === 1 ? 'Marginal' : 'Good'}
      </span>
    </div>
  );
}

function coverageBarSegments(row: BenchStrengthRow) {
  const gap = Math.min(row.coverageGapDays, 45);
  const riskPct = Math.round((gap / 45) * 100);
  const coveredPct = 100 - riskPct;
  if (row.severity === 'ok') {
    return [{ key: 'ok', pct: 100, color: 'var(--g)' }];
  }
  if (row.severity === 'critical') {
    return [
      { key: 'risk', pct: Math.max(riskPct, 55), color: 'var(--r)' },
      {
        key: 'rest',
        pct: Math.min(coveredPct, 45),
        color: 'color-mix(in oklab, var(--r) 18%, var(--s4))',
      },
    ];
  }
  return [
    { key: 'risk', pct: Math.max(riskPct, 35), color: 'var(--a)' },
    {
      key: 'rest',
      pct: Math.min(coveredPct, 65),
      color: 'color-mix(in oklab, var(--a) 18%, var(--s4))',
    },
  ];
}

export function BenchStrengthTab({ model }: { model: PeopleReadinessModel }) {
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('severity');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const branchName = model.activeBranch?.name ?? null;
  const current = branchName
    ? model.bench.find((b) => b.store === branchName) ?? null
    : null;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return model.bench
      .filter((row) => {
        if (riskFilter === 'critical' && row.severity !== 'critical') return false;
        if (riskFilter === 'high' && row.severity !== 'high') return false;
        if (riskFilter === 'ok' && row.severity !== 'ok') return false;
        if (!q) return true;
        const hay = [
          row.store,
          row.city,
          row.state,
          row.region,
          ...row.keyReps.map((r) => `${r.name} ${r.role}`),
          ...row.keyRepsAtRisk,
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => compareRows(a, b, sortKey, sortDir));
  }, [model.bench, riskFilter, search, sortKey, sortDir]);

  const paged = usePeoplePagedRows(filtered, PAGE_SIZE);

  const rankByStore = useMemo(() => {
    const ranked = [...model.bench].sort(sortCoverageWorstFirst);
    return new Map(ranked.map((row, i) => [row.store, i + 1]));
  }, [model.bench]);

  const filterCounts = useMemo(
    () => ({
      all: model.bench.length,
      critical: model.bench.filter((b) => b.severity === 'critical').length,
      high: model.bench.filter((b) => b.severity === 'high').length,
      ok: model.bench.filter((b) => b.severity === 'ok').length,
    }),
    [model.bench],
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(key);
    setSortDir(key === 'store' || key === 'reps' ? 'asc' : 'asc');
  };

  const filterButtons: { id: RiskFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: filterCounts.all },
    { id: 'critical', label: 'Red exposure', count: filterCounts.critical },
    { id: 'high', label: 'High risk', count: filterCounts.high },
    { id: 'ok', label: 'Covered', count: filterCounts.ok },
  ];

  if (!branchName) {
    return <OwnerSelectBranchEmpty tabName="Bench Strength" />;
  }

  const currentReps = current ? formatKeyReps(current) : { primary: '—', more: null };

  return (
    <div className={PR.gapCards}>
      <PeopleKpiRow
        metrics={[
          {
            title: 'Backup ready',
            value: String(current?.backupReadyCount ?? 0),
            caption: current ? `${current.store} · coverage bench` : 'This rooftop',
            icon: CheckCircle2,
            iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
            valueClassName:
              (current?.backupReadyCount ?? 0) >= 2
                ? 'text-[color:var(--g)]'
                : (current?.backupReadyCount ?? 0) === 1
                  ? 'text-[color:var(--a)]'
                  : 'text-[color:var(--r)]',
          },
          {
            title: 'Coverage gap',
            value: current ? `${current.coverageGapDays}d` : '—',
            caption: currentReps.primary,
            icon: AlertTriangle,
            iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
            valueClassName: current ? gapToneClass(current.coverageGapDays) : undefined,
          },
          {
            title: 'Status',
            value: current ? SEVERITY_META[current.severity].badge : '—',
            caption: current?.region ?? 'Checked-out branch',
            icon: ShieldAlert,
            iconShell:
              current?.severity === 'critical'
                ? WORKSPACE_KPI_ICON_SHELL.orange
                : current?.severity === 'high'
                  ? WORKSPACE_KPI_ICON_SHELL.amber
                  : WORKSPACE_KPI_ICON_SHELL.emerald,
          },
        ]}
      />

      <CompareWithOtherBranches>
      <CoverageMapPanel
        bench={model.bench}
        activeStoreName={model.activeBranch?.name ?? null}
      />

      <PeoplePagedTableShell
        icon={ShieldAlert}
        iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
        title="Coverage & bench strength"
        subtitle={`${model.bench.length} stores · Worst first by severity, then coverage gap`}
        toolbar={
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {filterButtons.map((btn) => (
                <PeopleFilterChip
                  key={btn.id}
                  active={riskFilter === btn.id}
                  onClick={() => setRiskFilter(btn.id)}
                  count={btn.count}
                >
                  {btn.label}
                </PeopleFilterChip>
              ))}
            </div>

            <div className="relative ml-auto w-full min-w-[180px] sm:w-[220px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
                aria-hidden
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search store or rep"
                className="h-8 border-[color:var(--line2)] bg-[color:var(--s3)] pl-8 text-[12.5px] shadow-none"
              />
            </div>
          </>
        }
        columns={
          <>
            <SortableHead
              label="#"
              active={sortKey === 'severity' || sortKey === 'rank'}
              dir={sortDir}
              onClick={() => toggleSort('severity')}
              className="w-10"
            />
            <SortableHead
              label="Store"
              active={sortKey === 'store'}
              dir={sortDir}
              onClick={() => toggleSort('store')}
            />
            <SortableHead
              label="Key rep(s)"
              active={sortKey === 'reps'}
              dir={sortDir}
              onClick={() => toggleSort('reps')}
            />
            <SortableHead
              label="Backup"
              active={sortKey === 'backup'}
              dir={sortDir}
              onClick={() => toggleSort('backup')}
            />
            <TeamTableHeadCell className="min-w-[140px]">Coverage</TeamTableHeadCell>
            <SortableHead
              label="Gap"
              active={sortKey === 'gap'}
              dir={sortDir}
              onClick={() => toggleSort('gap')}
              className="w-[72px]"
              align="right"
            />
            <SortableHead
              label="Status"
              active={sortKey === 'severity'}
              dir={sortDir}
              onClick={() => toggleSort('severity')}
              className="w-[120px]"
            />
          </>
        }
        colSpan={7}
        empty="No stores match this filter."
        emptyContent={
          model.bench.length === 0 ? (
            <PeopleEmptyState
              icon={MapIcon}
              title="No stores mapped yet"
              detail="Coverage ranking appears once stores have bench-strength data."
            />
          ) : undefined
        }
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[980px]"
      >
        {paged.slice.map((row, i) => {
          const reps = formatKeyReps(row);
          const place = [row.city, row.state].filter((x) => x && x !== '—').join(', ') || '—';
          const rank = rankByStore.get(row.store) ?? '—';
          return (
            <TeamTableDataRow key={row.store} index={i}>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {rank}
              </TeamTableCell>
              <TeamTableCell compact>
                <div className="flex items-start gap-2.5">
                  <span
                    className={cn(
                      'mt-1.5 size-1.5 shrink-0 rounded-full',
                      SEVERITY_META[row.severity].rail,
                    )}
                    aria-hidden
                  />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[color:var(--t1)]">{row.store}</p>
                    <p className="mt-0.5 truncate text-[12px] text-[color:var(--t2)]">{place}</p>
                  </div>
                </div>
              </TeamTableCell>
              <TeamTableCell compact>
                <p className="truncate text-[color:var(--t1)]">{reps.primary}</p>
                {reps.more ? (
                  <p className="mt-0.5 truncate text-[12px] text-[color:var(--t2)]">{reps.more}</p>
                ) : null}
              </TeamTableCell>
              <TeamTableCell compact>
                <BackupMeter count={row.backupReadyCount} />
              </TeamTableCell>
              <TeamTableCell compact>
                <PeopleSegmentedBar
                  className="h-[6px] min-w-[96px]"
                  segments={coverageBarSegments(row)}
                />
              </TeamTableCell>
              <TeamTableCell compact className="text-right">
                <span
                  className={cn(
                    'text-[13px] font-semibold tabular-nums',
                    gapToneClass(row.coverageGapDays),
                  )}
                >
                  {row.coverageGapDays}d
                </span>
              </TeamTableCell>
              <TeamTableCell compact>
                <SeverityChip severity={row.severity} />
              </TeamTableCell>
            </TeamTableDataRow>
          );
        })}
      </PeoplePagedTableShell>
      </CompareWithOtherBranches>
    </div>
  );
}
