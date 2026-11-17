'use client';

import { useMemo, useState } from 'react';
import { Inbox } from 'lucide-react';
import {
  PEOPLE_TABLE_PAGE_SIZE,
  TeamTableCell,
  TeamTableDataRow,
  TeamTableHeadCell,
  TeamTableHeadRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { cn } from '@/lib/utils';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import type { AlertHistoryRecord, AlertsHistorySummary, BriefingStore } from '../api';
import { BriefingFiltersBar, BriefingTabShell } from '../BriefingTabShell';
import { BRIEFING_PAGINATION_CLASS, OUTCOME_LABEL, OWNER_ACTION_LABEL } from '../shared';
import { AlertHistoryDrawer } from './AlertHistoryDrawer';

const OUTCOME_STYLE: Record<string, string> = {
  resolved:
    'bg-[color:color-mix(in_oklab,var(--g)_12%,transparent)] text-[color:var(--g)]',
  still_open:
    'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)]',
  expired_no_action:
    'bg-[color:var(--s2)] text-[color:var(--t2)]',
  recurred:
    'bg-[color:color-mix(in_oklab,var(--a)_12%,transparent)] text-[color:var(--a)]',
};

const DATE_INPUT =
  'h-9 w-full min-w-0 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 text-sn-sm text-[color:var(--t1)] outline-none focus-visible:border-[color:var(--blue)]';

export function AlertsHistoryTab({
  summary: _summary,
  records,
  stores,
}: {
  summary: AlertsHistorySummary;
  records: AlertHistoryRecord[];
  stores: BriefingStore[];
}) {
  const [storeFilter, setStoreFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [outcomeFilter, setOutcomeFilter] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const alertTypes = useMemo(() => {
    const set = new Set(records.map((r) => r.alert_type).filter(Boolean));
    return [...set].sort();
  }, [records]);

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (storeFilter !== 'all' && r.store_id !== storeFilter) return false;
      if (typeFilter !== 'all' && r.alert_type !== typeFilter) return false;
      if (outcomeFilter !== 'all' && r.outcome !== outcomeFilter) return false;
      const d = new Date(r.date);
      if (from) {
        const start = new Date(from);
        if (d < start) return false;
      }
      if (to) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        if (d > end) return false;
      }
      return true;
    });
  }, [records, storeFilter, typeFilter, outcomeFilter, from, to]);

  const paged = usePeoplePagedRows(filtered, PEOPLE_TABLE_PAGE_SIZE);
  const selectedRecord = useMemo(
    () => records.find((r) => r.id === selectedId) ?? null,
    [records, selectedId],
  );

  const filtersActive =
    storeFilter !== 'all' || typeFilter !== 'all' || outcomeFilter !== 'all' || from || to;

  const clearFilters = () => {
    setStoreFilter('all');
    setTypeFilter('all');
    setOutcomeFilter('all');
    setFrom('');
    setTo('');
  };

  return (
    <div className="space-y-4">
      <BriefingFiltersBar className="sm:gap-2">
        <OwnerSelect
          value={storeFilter}
          onValueChange={setStoreFilter}
          options={[
            { value: 'all', label: 'All stores' },
            ...stores.map((s) => ({ value: s.id, label: s.name })),
          ]}
          size="sm"
          className="w-full min-w-[9rem] sm:w-auto"
          ariaLabel="Store"
        />
        <OwnerSelect
          value={typeFilter}
          onValueChange={setTypeFilter}
          options={[
            { value: 'all', label: 'All types' },
            ...alertTypes.map((t) => ({ value: t, label: t })),
          ]}
          size="sm"
          className="w-full min-w-[9rem] sm:w-auto"
          ariaLabel="Alert type"
        />
        <OwnerSelect
          value={outcomeFilter}
          onValueChange={setOutcomeFilter}
          options={[
            { value: 'all', label: 'All outcomes' },
            ...Object.entries(OUTCOME_LABEL).map(([id, label]) => ({
              value: id,
              label,
            })),
          ]}
          size="sm"
          className="w-full min-w-[9rem] sm:w-auto"
          searchPlaceholder={false}
          ariaLabel="Outcome"
        />
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className={cn(DATE_INPUT, 'w-full sm:w-auto sm:min-w-[10.5rem]')}
          aria-label="From date"
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className={cn(DATE_INPUT, 'w-full sm:w-auto sm:min-w-[10.5rem]')}
          aria-label="To date"
        />
        {filtersActive ? (
          <button
            type="button"
            className="text-sn-sm font-semibold text-[color:var(--blue)] hover:underline sm:ml-auto"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        ) : (
          <p className="text-sn-xs text-[color:var(--t3)] sm:ml-auto">
            {records.length} {records.length === 1 ? 'record' : 'records'}
          </p>
        )}
      </BriefingFiltersBar>

      <BriefingTabShell contentClassName="min-h-0">
        <div className="max-h-[min(420px,52vh)] overflow-y-auto overflow-x-auto">
          <Table className="min-w-[720px] text-left" containerClassName="overflow-visible">
            <TableHeader>
              <TeamTableHeadRow>
                <TeamTableHeadCell>Date</TeamTableHeadCell>
                <TeamTableHeadCell>Store</TeamTableHeadCell>
                <TeamTableHeadCell>Type</TeamTableHeadCell>
                <TeamTableHeadCell>Action</TeamTableHeadCell>
                <TeamTableHeadCell>Outcome</TeamTableHeadCell>
                <TeamTableHeadCell className="text-right">Days</TeamTableHeadCell>
              </TeamTableHeadRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={6} className="p-0">
                    <PeopleEmptyState
                      icon={Inbox}
                      title={
                        records.length === 0
                          ? 'No alert history yet'
                          : 'No records match these filters'
                      }
                      detail={
                        records.length === 0
                          ? 'Actions on digest flags and approvals are logged here.'
                          : 'Adjust filters or clear them to see the full ledger.'
                      }
                      action={
                        filtersActive ? (
                          <button
                            type="button"
                            className="text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
                            onClick={clearFilters}
                          >
                            Clear filters
                          </button>
                        ) : null
                      }
                    />
                  </TableCell>
                </TableRow>
              ) : (
                paged.slice.map((row, i) => {
                  const outcomeStyle =
                    OUTCOME_STYLE[row.outcome] ?? OUTCOME_STYLE.expired_no_action;
                  const selected = selectedId === row.id;
                  return (
                    <TeamTableDataRow
                      key={row.id}
                      index={i}
                      className={cn('cursor-pointer', selected && 'bg-[color:var(--s2)]/40')}
                      onClick={() => setSelectedId(row.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(row.id);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`Open alert history for ${row.store_name || row.alert_type}`}
                    >
                      <TeamTableCell className="tabular-nums text-[color:var(--t2)]">
                        {new Date(row.date).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </TeamTableCell>
                      <TeamTableCell className="font-medium text-[color:var(--t1)]">
                        {row.store_name || ''}
                      </TeamTableCell>
                      <TeamTableCell>{row.alert_type}</TeamTableCell>
                      <TeamTableCell>
                        {OWNER_ACTION_LABEL[row.owner_action_taken] || row.owner_action_taken}
                      </TeamTableCell>
                      <TeamTableCell>
                        <span
                          className={cn(
                            'inline-flex rounded-full px-2 py-0.5 text-sn-xs font-medium',
                            outcomeStyle,
                          )}
                        >
                          {OUTCOME_LABEL[row.outcome] || row.outcome}
                        </span>
                      </TeamTableCell>
                      <TeamTableCell className="text-right font-semibold tabular-nums text-[color:var(--t1)]">
                        {row.days_open}
                      </TeamTableCell>
                    </TeamTableDataRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        <DataTablePagination
          currentPage={paged.page}
          totalPages={paged.totalPages}
          totalItems={paged.totalItems}
          itemsPerPage={paged.pageSize}
          onPageChange={paged.setPage}
          showWhenEmpty
          className={BRIEFING_PAGINATION_CLASS}
        />
      </BriefingTabShell>

      <AlertHistoryDrawer
        record={selectedRecord}
        open={selectedId != null}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}