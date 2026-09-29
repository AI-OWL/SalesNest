'use client';

import { useMemo, useState } from 'react';
import {
  Building2,
  Clock3,
  Flame,
  Search,
  Target,
  TrendingUp,
} from 'lucide-react';
import { ToneChip } from '@/components/analytics/analyticsUi';
import { Input } from '@/components/ui/input';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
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
} from '@/features/owner-portfolio/people-readiness/peopleUi';
import { HEAT_META, formatPct } from '@/features/owner-portfolio/training-dna/shared';
import { cn } from '@/lib/utils';
import type { LeaderboardSelection } from './LeaderboardReportDrawer';
import {
  rankBadgeClass,
  readinessTone,
  type BranchInsightId,
  type LeaderboardsModel,
} from './model';

const INSIGHT_TABS = [
  { id: 'rooftops' as const, label: 'Rooftop Leaderboards', icon: Building2 },
  { id: 'skill-gaps' as const, label: 'Skill Gaps', icon: Target },
  { id: 'ramp' as const, label: 'Ramp Up Speed', icon: Clock3 },
  { id: 'training-roi' as const, label: 'Training ROI', icon: TrendingUp },
];

function RankCell({ rank }: { rank: number }) {
  return (
    <span
      className={cn(
        'inline-flex size-7 items-center justify-center rounded-md text-sn-xs font-bold tabular-nums',
        rankBadgeClass(rank),
      )}
    >
      {rank}
    </span>
  );
}

function RooftopsSection({
  model,
  onSelect,
}: {
  model: LeaderboardsModel;
  onSelect: (s: LeaderboardSelection) => void;
}) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return model.rooftops;
    return model.rooftops.filter(
      (r) => r.store.toLowerCase().includes(q) || r.brand.toLowerCase().includes(q),
    );
  }, [model.rooftops, search]);
  const paged = usePeoplePagedRows(filtered, 12);

  return (
    <div className="space-y-5">
      <p className="text-sn-sm text-[color:var(--t2)]">
        Side-by-side ranking of every rooftop on training completion, average rep scores, and
        voice-bot practice hours. Select a store for the full report.
      </p>

      <PeopleKpiTiles
        tiles={[
          {
            label: 'Rooftops ranked',
            value: String(model.storeCount),
            sub: model.groupName,
            icon: Building2,
            tone: 'blue',
          },
          {
            label: 'Avg completion',
            value: model.portfolio.avgCompletion == null ? '0' : `${model.portfolio.avgCompletion}%`,
            sub: 'Portfolio training rate',
            icon: Flame,
            tone: 'green',
          },
          {
            label: 'Avg rep score',
            value: model.portfolio.avgRepScore == null ? '0' : String(model.portfolio.avgRepScore),
            sub: 'Quiz average',
            icon: Target,
            tone: 'neutral',
          },
          {
            label: 'Practice hours',
            value:
              model.portfolio.practiceHoursTotal == null
                ? '0'
                : `${model.portfolio.practiceHoursTotal}h`,
            sub: 'Tracked practice time',
            icon: Clock3,
            tone: 'amber',
          },
        ]}
      />

      <PeoplePagedTableShell
        icon={Building2}
        iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
        title="Rooftop leaderboard"
        subtitle="Sorted by training completion · click a row for the full report"
        toolbar={
          <div className="relative w-full min-w-[180px] sm:ml-auto sm:w-[240px]">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
              aria-hidden
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rooftop"
              className="h-8 border-[color:var(--line2)] bg-[color:var(--s3)] pl-8 text-sn-sm shadow-none"
              aria-label="Filter rooftops"
            />
          </div>
        }
        columns={
          <>
            <TeamTableHeadCell>Rank</TeamTableHeadCell>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>Completion</TeamTableHeadCell>
            <TeamTableHeadCell>Avg score</TeamTableHeadCell>
            <TeamTableHeadCell>Practice hrs</TeamTableHeadCell>
            <TeamTableHeadCell>Readiness</TeamTableHeadCell>
            <TeamTableHeadCell>Close rate</TeamTableHeadCell>
          </>
        }
        colSpan={7}
        empty="No rooftops match this search."
        emptyContent={
          model.rooftops.length === 0 ? (
            <PeopleEmptyState
              icon={Building2}
              title="No rooftops in this portfolio yet"
              detail="Add dealerships under Branches, then return here to compare training and practice."
            />
          ) : undefined
        }
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[920px]"
      >
        {paged.slice.map((row, i) => (
          <TeamTableDataRow
            key={row.id}
            index={i}
            className="cursor-pointer"
            onClick={() => onSelect({ kind: 'rooftop', row })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect({ kind: 'rooftop', row });
              }
            }}
            tabIndex={0}
            role="button"
            aria-label={`Open report for ${row.store}`}
          >
            <TeamTableCell compact>
              <RankCell rank={row.rank} />
            </TeamTableCell>
            <TeamTableCell compact className="font-medium">
              <span className="block">{row.store}</span>
              <span className="mt-0.5 block text-sn-xs font-normal text-[color:var(--t2)]">
                {row.brand}
              </span>
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums">
              {Math.round(row.moduleCompletionPct)}%
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.quizAvg == null ? '0' : row.quizAvg}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.practiceHours == null ? '0' : `${row.practiceHours}h`}
            </TeamTableCell>
            <TeamTableCell compact>
              {row.readinessAvg == null ? (
                <span className="text-[color:var(--t2)]">0</span>
              ) : (
                <ToneChip tone={readinessTone(row.readinessAvg)}>{row.readinessAvg}</ToneChip>
              )}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.closeRate == null ? '0' : `${row.closeRate}%`}
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}

function SkillGapsSection({
  model,
  onSelect,
}: {
  model: LeaderboardsModel;
  onSelect: (s: LeaderboardSelection) => void;
}) {
  const heatmap = model.skillHeatmap;

  return (
    <div className="space-y-5">
      <p className="text-sn-sm text-[color:var(--t2)]">
        Heatmap of common weak spots across stores. Select a store callout for the full strength /
        struggle report.
      </p>

      {model.skillCallouts.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {model.skillCallouts.slice(0, 9).map((c) => (
            <button
              key={c.storeId}
              type="button"
              onClick={() =>
                onSelect({
                  kind: 'skill-store',
                  storeName: c.storeName,
                  strongest: c.strongest,
                  weakest: c.weakest,
                  strongPass: c.strongPass,
                  weakPass: c.weakPass,
                })
              }
              className="rounded-[11px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-3.5 text-left transition-colors hover:border-[color:var(--blue)]/40 hover:bg-[color:var(--s2)]"
            >
              <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{c.storeName}</p>
              <p className="mt-2 text-sn-xs text-[color:var(--t2)]">
                <span className="text-[color:var(--g)]">Excels</span> · {c.strongest ?? ''}
              </p>
              <p className="mt-1 text-sn-xs text-[color:var(--t2)]">
                <span className="text-[color:var(--r)]">Struggles</span> · {c.weakest ?? ''}
              </p>
            </button>
          ))}
        </div>
      ) : null}

      {!heatmap || heatmap.stores.length === 0 || heatmap.rows.length === 0 ? (
        <PeoplePanel>
          <PeopleEmptyState
            icon={Target}
            title="Skill gap heatmap not ready"
            detail="Objection practice is still thin. Once locations run practice, weak spots appear here."
          />
        </PeoplePanel>
      ) : (
        <PeoplePanel padded={false} className="overflow-x-auto">
          <div className="min-w-[720px] px-4 py-4">
            <div
              className="grid gap-1"
              style={{
                gridTemplateColumns: `minmax(140px,1.2fr) repeat(${heatmap.stores.length}, minmax(72px,1fr))`,
              }}
            >
              <div className="px-2 py-2 text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                Objection
              </div>
              {heatmap.stores.map((s) => (
                <div
                  key={s.id}
                  className="truncate px-1 py-2 text-center text-sn-xs font-semibold text-[color:var(--t2)]"
                  title={s.name}
                >
                  {s.name}
                </div>
              ))}
              {heatmap.rows.map((row) => (
                <div key={row.objection_category_id} className="contents">
                  <div className="flex items-center px-2 py-1.5 text-sn-sm font-medium text-[color:var(--t1)]">
                    {row.name}
                  </div>
                  {heatmap.stores.map((store) => {
                    const cell = row.cells.find((c) => c.store_id === store.id);
                    const level = cell?.level ?? 'insufficient';
                    const meta = HEAT_META[level] ?? HEAT_META.insufficient;
                    const callout = model.skillCallouts.find((c) => c.storeId === store.id);
                    return (
                      <button
                        key={`${row.objection_category_id}-${store.id}`}
                        type="button"
                        className={cn(
                          'rounded-md px-1 py-2 text-center text-sn-xs font-semibold tabular-nums transition-colors',
                          meta.bg,
                          meta.text,
                        )}
                        onClick={() =>
                          onSelect({
                            kind: 'skill-store',
                            storeName: store.name,
                            strongest: callout?.strongest ?? null,
                            weakest: callout?.weakest ?? null,
                            strongPass: callout?.strongPass ?? null,
                            weakPass: callout?.weakPass ?? null,
                          })
                        }
                        aria-label={`${row.name} at ${store.name}`}
                      >
                        {cell?.pass_rate == null ? '0' : formatPct(cell.pass_rate)}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-3 px-2 text-sn-xs text-[color:var(--t3)]">
              {(['strong', 'moderate', 'weak', 'insufficient'] as const).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span className={cn('size-2.5 rounded-sm', HEAT_META[k].bg)} aria-hidden />
                  {HEAT_META[k].label}
                </span>
              ))}
            </div>
          </div>
        </PeoplePanel>
      )}
    </div>
  );
}

function RampSection({
  model,
  onSelect,
}: {
  model: LeaderboardsModel;
  onSelect: (s: LeaderboardSelection) => void;
}) {
  const paged = usePeoplePagedRows(model.rampByStore, 12);

  return (
    <div className="space-y-5">
      <p className="text-sn-sm text-[color:var(--t2)]">
        Average days for new hires at each store to finish onboarding and hit benchmark scores before
        live leads. Faster is better.
      </p>

      <PeoplePagedTableShell
        icon={Clock3}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title="Time to floor by store"
        subtitle="Sorted fastest first · select a store for the ramp report"
        columns={
          <>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>New hires</TeamTableHeadCell>
            <TeamTableHeadCell>Avg days</TeamTableHeadCell>
            <TeamTableHeadCell>Median</TeamTableHeadCell>
            <TeamTableHeadCell>On track</TeamTableHeadCell>
            <TeamTableHeadCell>Avg readiness</TeamTableHeadCell>
          </>
        }
        colSpan={6}
        empty="No new hire groups yet."
        emptyContent={
          model.rampByStore.length === 0 ? (
            <PeopleEmptyState
              icon={Clock3}
              title="No new hire ramp data yet"
              detail="Once hires enroll and progress through modules, time to floor appears per store."
            />
          ) : undefined
        }
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[760px]"
      >
        {paged.slice.map((row, i) => (
          <TeamTableDataRow
            key={row.store}
            index={i}
            className="cursor-pointer"
            onClick={() => onSelect({ kind: 'ramp', row })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect({ kind: 'ramp', row });
              }
            }}
            tabIndex={0}
            role="button"
            aria-label={`Open ramp report for ${row.store}`}
          >
            <TeamTableCell compact className="font-medium">
              {row.store}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums">
              {row.hireCount}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums">
              {row.avgDaysToFloor == null ? '0' : `${row.avgDaysToFloor}d`}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.medianDaysToFloor == null ? '0' : `${row.medianDaysToFloor}d`}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.onTrackPct == null ? '0' : `${row.onTrackPct}%`}
            </TeamTableCell>
            <TeamTableCell compact>
              {row.avgReadiness == null ? (
                <span className="text-[color:var(--t2)]">0</span>
              ) : (
                <ToneChip tone={readinessTone(row.avgReadiness)}>{row.avgReadiness}</ToneChip>
              )}
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}

function TrainingRoiSection({
  model,
  onSelect,
}: {
  model: LeaderboardsModel;
  onSelect: (s: LeaderboardSelection) => void;
}) {
  const paged = usePeoplePagedRows(model.trainingRoi, 12);

  return (
    <div className="space-y-5">
      <p className="text-sn-sm text-[color:var(--t2)]">
        Overlay training completion against CRM conversion signals. Gross profit per vehicle and
        showroom appointments stay blank until those feeds are connected.
      </p>

      <PeoplePagedTableShell
        icon={TrendingUp}
        iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
        title="Training ROI vs sales conversion"
        subtitle="Completion · scores · close rate · select for the full overlay"
        columns={
          <>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>Completion</TeamTableHeadCell>
            <TeamTableHeadCell>Avg score</TeamTableHeadCell>
            <TeamTableHeadCell>Close rate</TeamTableHeadCell>
            <TeamTableHeadCell>GP / vehicle</TeamTableHeadCell>
            <TeamTableHeadCell>Showroom appts</TeamTableHeadCell>
            <TeamTableHeadCell>ROI index</TeamTableHeadCell>
          </>
        }
        colSpan={7}
        empty="No stores to compare."
        emptyContent={
          model.trainingRoi.length === 0 ? (
            <PeopleEmptyState
              icon={TrendingUp}
              title="No stores to overlay yet"
              detail="Add rooftops and training activity, then return to compare completion against close rates."
            />
          ) : undefined
        }
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[920px]"
      >
        {paged.slice.map((row, i) => (
          <TeamTableDataRow
            key={row.id}
            index={i}
            className="cursor-pointer"
            onClick={() => onSelect({ kind: 'roi', row })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect({ kind: 'roi', row });
              }
            }}
            tabIndex={0}
            role="button"
            aria-label={`Open training ROI report for ${row.store}`}
          >
            <TeamTableCell compact className="font-medium">
              <span className="block">{row.store}</span>
              <span className="mt-0.5 block text-sn-xs font-normal text-[color:var(--t2)]">
                {row.brand}
              </span>
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums">
              {Math.round(row.trainingCompletionPct)}%
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.avgRepScore == null ? '0' : row.avgRepScore}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.closeRate == null ? '0' : `${row.closeRate}%`}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              0
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              0
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums font-medium">
              {row.roiIndex == null ? '0' : row.roiIndex}
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}

export function BranchesLeaderboardTab({
  model,
  insight,
  onInsightChange,
  onSelect,
}: {
  model: LeaderboardsModel;
  insight: BranchInsightId;
  onInsightChange: (id: BranchInsightId) => void;
  onSelect: (s: LeaderboardSelection) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="border-b border-[color:var(--line2)]">
        <PageSectionTabBar
          tabs={INSIGHT_TABS}
          active={insight}
          onChange={onInsightChange}
          ariaLabel="Branch leaderboard insights"
          className="overflow-x-auto"
        />
      </div>

      {insight === 'rooftops' ? <RooftopsSection model={model} onSelect={onSelect} /> : null}
      {insight === 'skill-gaps' ? <SkillGapsSection model={model} onSelect={onSelect} /> : null}
      {insight === 'ramp' ? <RampSection model={model} onSelect={onSelect} /> : null}
      {insight === 'training-roi' ? (
        <TrainingRoiSection model={model} onSelect={onSelect} />
      ) : null}
    </div>
  );
}
