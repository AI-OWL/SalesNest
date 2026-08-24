'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { EmptyPanel } from '@/components/analytics/analyticsUi';
import {
  ADMIN_EMPTY,
  AdminBlock,
  AdminDetailTable,
  AdminPill,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { Input } from '@/components/ui/input';
import {
  buildAssignedScenarioRows,
  formatPracticeDate,
  scoreTone,
  truncateLabel,
  type VoiceAssignedScenarioRow,
} from '@/lib/analytics/voiceAnalyticsDerived';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';

type Props = {
  data: VoiceLiveAnalyticsPayload;
  scopeLabel?: string;
  repScope?: string;
  onRepClick?: (userId: string) => void;
};

export function VoiceAssignedScenariosPanel({
  data,
  scopeLabel,
  repScope = 'all',
  onRepClick,
}: Props) {
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    let list = buildAssignedScenarioRows(data);
    if (repScope !== 'all') {
      list = list.filter((r) => r.userId === repScope);
    }
    return list;
  }, [data, repScope]);

  const q = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.scenarioTitle.toLowerCase().includes(q),
    );
  }, [rows, q]);

  const scopeSuffix =
    scopeLabel && scopeLabel !== 'All reps' ? ` for ${scopeLabel}` : '';

  if (rows.length === 0) {
    return (
      <AdminBlock
        title="Assigned scenario performance"
        subtitle={`No assigned scenarios in Training Hub${scopeSuffix}. Assign scenarios from the hub to track rep scores here.`}
      >
        <EmptyPanel
          title="No assignments yet"
          hint="When you assign Training Hub scenarios to reps, their practice scores will show up in this table."
          minHeight={0}
        />
      </AdminBlock>
    );
  }

  return (
    <AdminBlock
      title="Assigned scenario performance"
      subtitle={`${filtered.length} assignment${filtered.length === 1 ? '' : 's'}${scopeSuffix}. Scores reflect practice in the selected date range.`}
      action={
        <div className="relative w-full sm:max-w-[280px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
            aria-hidden
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search rep or scenario"
            className="h-9 rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)] pl-9"
            aria-label="Search assigned scenarios"
          />
        </div>
      }
    >
      {filtered.length === 0 ? (
        <EmptyPanel
          title="No matches"
          hint="Try another rep or scenario name."
          minHeight={0}
        />
      ) : (
        <AdminDetailTable
          columns={[
            'Rep',
            'Scenario',
            { label: 'Sessions', align: 'right' },
            { label: 'Completed', align: 'right' },
            { label: 'Best score', align: 'right' },
            { label: 'Avg score', align: 'right' },
            'Last practice',
            'Status',
          ]}
          scrollable
          empty="No assigned scenario rows."
          rows={filtered.map((row) => rowCells(row, onRepClick))}
        />
      )}
    </AdminBlock>
  );
}

function rowCells(
  row: VoiceAssignedScenarioRow,
  onRepClick?: (userId: string) => void,
) {
  return {
    key: `${row.userId}:${row.scenarioId}`,
    onClick: onRepClick ? () => onRepClick(row.userId) : undefined,
    cells: [
      <span key="rep" className="font-medium text-[color:var(--t1)]">
        {row.name}
      </span>,
      <span key="sc" className="max-w-[14rem] truncate text-[12px] text-[color:var(--t2)]">
        {truncateLabel(row.scenarioTitle, 48)}
      </span>,
      <span key="sess" className="tabular-nums text-[12px]">
        {row.sessionCount}
        {row.abandonedSessions > 0 ? (
          <span className="text-[color:var(--a)]"> · {row.abandonedSessions} drop</span>
        ) : null}
      </span>,
      <span key="done" className="tabular-nums text-[12px] text-[color:var(--t2)]">
        {row.completedSessions}
      </span>,
      row.bestScore == null ? (
        ADMIN_EMPTY
      ) : (
        <AdminPill key="best" tone={scoreTone(row.bestScore)}>
          {row.bestScore}
        </AdminPill>
      ),
      row.avgScore == null ? (
        ADMIN_EMPTY
      ) : (
        <span key="avg" className="tabular-nums text-[12px] text-[color:var(--t2)]">
          {row.avgScore}
        </span>
      ),
      <span key="last" className="tabular-nums text-[12px] text-[color:var(--t2)]">
        {formatPracticeDate(row.lastPracticedAt)}
      </span>,
      <AdminPill key="st" tone={row.statusTone}>
        {row.statusLabel}
      </AdminPill>,
    ],
  };
}
