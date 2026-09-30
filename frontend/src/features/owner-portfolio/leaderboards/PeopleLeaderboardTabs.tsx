'use client';

import { useMemo, useState } from 'react';
import { Search, UserCog, Users } from 'lucide-react';
import { ToneChip } from '@/components/analytics/analyticsUi';
import { Input } from '@/components/ui/input';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { cn } from '@/lib/utils';
import type { LeaderboardSelection } from './LeaderboardReportDrawer';
import { rankBadgeClass, type LeaderboardsModel } from './model';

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

function SearchBox({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <div className="relative w-full min-w-[180px] sm:ml-auto sm:w-[240px]">
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
        aria-hidden
      />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-8 border-[color:var(--line2)] bg-[color:var(--s3)] pl-8 text-sn-sm shadow-none"
        aria-label={label}
      />
    </div>
  );
}

export function ManagersLeaderboardTab({
  model,
  onSelect,
}: {
  model: LeaderboardsModel;
  onSelect: (s: LeaderboardSelection) => void;
}) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return model.managers;
    return model.managers.filter(
      (m) => m.name.toLowerCase().includes(q) || m.store.toLowerCase().includes(q),
    );
  }, [model.managers, search]);
  const paged = usePeoplePagedRows(filtered, 12);

  return (
    <div className="space-y-5">
      <p className="text-sn-sm text-[color:var(--t2)]">
        Managers ranked by engagement and review responsiveness. Select a manager for the full
        performance report.
      </p>

      <PeoplePagedTableShell
        icon={UserCog}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title="Manager leaderboard"
        subtitle="Engagement first · lag and pending reviews when available"
        toolbar={
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search manager"
            label="Filter managers"
          />
        }
        columns={
          <>
            <TeamTableHeadCell>Rank</TeamTableHeadCell>
            <TeamTableHeadCell>Manager</TeamTableHeadCell>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>Pending</TeamTableHeadCell>
            <TeamTableHeadCell>Response</TeamTableHeadCell>
            <TeamTableHeadCell>Engagement</TeamTableHeadCell>
            <TeamTableHeadCell>Flag</TeamTableHeadCell>
          </>
        }
        colSpan={7}
        empty="No managers match this search."
        emptyContent={
          model.managers.length === 0 ? (
            <PeopleEmptyState
              icon={UserCog}
              title="No manager signals yet"
              detail="Manager lag and friction appear once coaching reviews and enablement feeds are active."
            />
          ) : undefined
        }
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[860px]"
      >
        {paged.slice.map((row, i) => (
          <TeamTableDataRow
            key={row.id}
            index={i}
            className="cursor-pointer"
            onClick={() => onSelect({ kind: 'manager', row })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect({ kind: 'manager', row });
              }
            }}
            tabIndex={0}
            role="button"
            aria-label={`Open report for ${row.name}`}
          >
            <TeamTableCell compact>
              <RankCell rank={row.rank} />
            </TeamTableCell>
            <TeamTableCell compact className="font-medium">
              {row.name}
            </TeamTableCell>
            <TeamTableCell compact className="text-[color:var(--t2)]">
              {row.store}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums">
              {row.pendingReviews}
            </TeamTableCell>
            <TeamTableCell
              compact
              className={cn(
                'tabular-nums',
                row.responseHours != null && row.responseHours >= 24
                  ? 'text-[color:var(--a)]'
                  : 'text-[color:var(--t2)]',
              )}
            >
              {row.responseHours == null
                ? '0'
                : row.responseHours < 24
                  ? `${Math.round(row.responseHours)}h`
                  : `${Math.round(row.responseHours / 24)}d`}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.engagementScore == null ? '0' : row.engagementScore}
            </TeamTableCell>
            <TeamTableCell compact>
              {row.disengaged ? (
                <ToneChip tone="amber">Needs attention</ToneChip>
              ) : (
                <ToneChip tone="green">On track</ToneChip>
              )}
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}

export function SalesRepsLeaderboardTab({
  model,
  onSelect,
}: {
  model: LeaderboardsModel;
  onSelect: (s: LeaderboardSelection) => void;
}) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return model.salesReps;
    return model.salesReps.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.store.toLowerCase().includes(q) ||
        r.region.toLowerCase().includes(q),
    );
  }, [model.salesReps, search]);
  const paged = usePeoplePagedRows(filtered, 12);

  return (
    <div className="space-y-5">
      <p className="text-sn-sm text-[color:var(--t2)]">
        Sales reps ranked by quiz performance and readiness band. Select a rep for the full skill
        report.
      </p>

      <PeoplePagedTableShell
        icon={Users}
        iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
        title="Sales rep leaderboard"
        subtitle="Highest scores first · weak skills shown when flagged"
        toolbar={
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search sales rep"
            label="Filter sales reps"
          />
        }
        columns={
          <>
            <TeamTableHeadCell>Rank</TeamTableHeadCell>
            <TeamTableHeadCell>Rep</TeamTableHeadCell>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>Score</TeamTableHeadCell>
            <TeamTableHeadCell>Band</TeamTableHeadCell>
            <TeamTableHeadCell>Tenure</TeamTableHeadCell>
            <TeamTableHeadCell>Weak skills</TeamTableHeadCell>
          </>
        }
        colSpan={7}
        empty="No sales reps match this search."
        emptyContent={
          model.salesReps.length === 0 ? (
            <PeopleEmptyState
              icon={Users}
              title="No sales reps ranked yet"
              detail="Rep readiness signals populate this board once learners start modules and quizzes."
            />
          ) : undefined
        }
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[900px]"
      >
        {paged.slice.map((row, i) => (
          <TeamTableDataRow
            key={row.id}
            index={i}
            className="cursor-pointer"
            onClick={() => onSelect({ kind: 'salesrep', row })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect({ kind: 'salesrep', row });
              }
            }}
            tabIndex={0}
            role="button"
            aria-label={`Open report for ${row.name}`}
          >
            <TeamTableCell compact>
              <RankCell rank={row.rank} />
            </TeamTableCell>
            <TeamTableCell compact className="font-medium">
              {row.name}
            </TeamTableCell>
            <TeamTableCell compact className="text-[color:var(--t2)]">
              {row.store}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums">
              {row.quizScore == null ? '0' : row.quizScore}
            </TeamTableCell>
            <TeamTableCell compact>
              <ToneChip
                tone={row.band === 'green' ? 'green' : row.band === 'yellow' ? 'amber' : 'red'}
              >
                {row.band}
              </ToneChip>
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.tenureDays}d
            </TeamTableCell>
            <TeamTableCell compact className="max-w-[220px] truncate text-[color:var(--t2)]">
              {row.weakSkills.length === 0 ? '0' : row.weakSkills.slice(0, 2).join(', ')}
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}

export function UsersLeaderboardTab({
  model,
  onSelect,
}: {
  model: LeaderboardsModel;
  onSelect: (s: LeaderboardSelection) => void;
}) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return model.users;
    return model.users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.store.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q),
    );
  }, [model.users, search]);
  const paged = usePeoplePagedRows(filtered, 12);

  return (
    <div className="space-y-5">
      <p className="text-sn-sm text-[color:var(--t2)]">
        Combined ranking of managers and sales reps by performance score. Select anyone for the full
        report.
      </p>

      <PeoplePagedTableShell
        icon={Users}
        iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
        title="Users leaderboard"
        subtitle="Managers and sales reps · scored when signals exist"
        toolbar={
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search user"
            label="Filter users"
          />
        }
        columns={
          <>
            <TeamTableHeadCell>Rank</TeamTableHeadCell>
            <TeamTableHeadCell>Name</TeamTableHeadCell>
            <TeamTableHeadCell>Role</TeamTableHeadCell>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>Score</TeamTableHeadCell>
            <TeamTableHeadCell>Detail</TeamTableHeadCell>
          </>
        }
        colSpan={6}
        empty="No users match this search."
        emptyContent={
          model.users.length === 0 ? (
            <PeopleEmptyState
              icon={Users}
              title="No users to rank yet"
              detail="Invite managers and sales reps, then return once training and coaching signals are flowing."
            />
          ) : undefined
        }
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[820px]"
      >
        {paged.slice.map((row, i) => (
          <TeamTableDataRow
            key={row.id}
            index={i}
            className="cursor-pointer"
            onClick={() => onSelect({ kind: 'user', row })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect({ kind: 'user', row });
              }
            }}
            tabIndex={0}
            role="button"
            aria-label={`Open report for ${row.name}`}
          >
            <TeamTableCell compact>
              <RankCell rank={row.rank} />
            </TeamTableCell>
            <TeamTableCell compact className="font-medium">
              {row.name}
            </TeamTableCell>
            <TeamTableCell compact className="capitalize text-[color:var(--t2)]">
              {row.role === 'salesrep' ? 'Sales rep' : row.role}
            </TeamTableCell>
            <TeamTableCell compact className="text-[color:var(--t2)]">
              {row.store}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums">
              {row.score == null ? '0' : row.score}
            </TeamTableCell>
            <TeamTableCell compact className="max-w-[260px] truncate text-[color:var(--t2)]">
              {row.detail}
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
