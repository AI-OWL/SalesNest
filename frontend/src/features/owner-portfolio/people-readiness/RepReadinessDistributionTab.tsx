'use client';

import { useMemo, useState } from 'react';
import { Users } from 'lucide-react';
import {
  OwnerAnalyticsChartRow,
  OwnerRepMixChart,
  OwnerStoreGreenPctChart,
} from '@/features/owner-portfolio/ownerAnalyticsCharts';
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
  PeopleReadinessModel,
  ReadinessBand,
  RepReadinessRow,
} from '@/features/owner-portfolio/people-readiness/model';

const BAND = {
  green: { label: 'Ready', color: 'var(--g)' },
  yellow: { label: 'Watch', color: 'var(--a)' },
  red: { label: 'At risk', color: 'var(--r)' },
} as const;

function BandBadge({ band }: { band: ReadinessBand }) {
  const meta = BAND[band];
  return (
    <span className="inline-flex items-center gap-1.5 text-sn-sm font-semibold text-[color:var(--t1)]">
      <span className="size-2 shrink-0 rounded-full" style={{ background: meta.color }} aria-hidden />
      {meta.label}
    </span>
  );
}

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
      title={
        selectedBand
          ? `Reps at ${branchName} · ${BAND[selectedBand].label} (${visible.length})`
          : `Reps at ${branchName} · ${reps.length}`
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
            <BandBadge band={rep.band} />
          </TeamTableCell>
          <TeamTableCell compact className="text-[color:var(--t1)]">
            {[rep.pinpointer, rep.weakObjectionCategories[0]].filter(Boolean).join(' · ') || '—'}
          </TeamTableCell>
          <TeamTableCell compact className="text-right tabular-nums text-[color:var(--t1)]">
            {rep.quizScore != null ? String(rep.quizScore) : '0'}
          </TeamTableCell>
        </TeamTableDataRow>
      ))}
    </PeoplePagedTableShell>
  );
}

function BandFilterChips({
  selected,
  onSelect,
}: {
  selected: ReadinessBand | null;
  onSelect: (band: ReadinessBand | null) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {(['green', 'yellow', 'red'] as const).map((band) => (
        <button
          key={band}
          type="button"
          aria-pressed={selected === band}
          onClick={() => onSelect(selected === band ? null : band)}
          className={cn(
            'rounded-lg border border-[color:var(--line2)] px-3 py-1.5 text-sn-sm font-semibold text-[color:var(--t1)] transition-colors',
            selected === band &&
              'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))]',
          )}
        >
          {BAND[band].label}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onSelect(null)}
        className={cn(
          'rounded-lg border border-[color:var(--line2)] px-3 py-1.5 text-sn-sm font-semibold text-[color:var(--t1)]',
          selected === null &&
            'border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))]',
        )}
      >
        All reps
      </button>
    </div>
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
    return (
      <div className="space-y-4 sm:space-y-5">
        <OwnerAnalyticsChartRow>
          <OwnerRepMixChart bucket={model.portfolioMix} title="Portfolio mix" />
          <OwnerStoreGreenPctChart buckets={model.distributionByStore} />
        </OwnerAnalyticsChartRow>
        <OwnerSelectBranchEmpty tabName="Rep Readiness" />
      </div>
    );
  }

  const branchBucket = focusBucket ?? {
    green: 0,
    yellow: 0,
    red: 0,
    total: 0,
  };

  return (
    <div className={cn('relative space-y-4 sm:space-y-5')}>
      <OwnerAnalyticsChartRow>
        <OwnerRepMixChart bucket={branchBucket} title={activeBranchName} />
        <OwnerStoreGreenPctChart buckets={model.distributionByStore} />
      </OwnerAnalyticsChartRow>

      <BandFilterChips
        selected={drill?.band ?? null}
        onSelect={(band) => (band ? openBand(band) : setDrill(null))}
      />

      <BranchRepsRoster
        branchName={activeBranchName}
        reps={branchReps}
        selectedBand={drill?.band ?? null}
      />
    </div>
  );
}
