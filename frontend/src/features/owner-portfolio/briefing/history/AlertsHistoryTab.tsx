'use client';

import { Fragment, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, History, Inbox } from 'lucide-react';
import { CardHeading } from '@/components/analytics/analyticsUi';
import {
  OWNER_TABLE_PAGINATION_CLASS,
  OWNER_TABLE_SHELL_CLASS,
  PEOPLE_TABLE_BODY_CLASS,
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
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { cn } from '@/lib/utils';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import type {
  AlertHistoryRecord,
  AlertsHistorySummary,
  BriefingStore,
} from '../api';
import { OUTCOME_LABEL, OWNER_ACTION_LABEL } from '../shared';
import { AlertTimeline } from './AlertTimeline';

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
  'h-8 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 text-[12.5px] text-[color:var(--t1)] outline-none focus-visible:border-[color:var(--blue)]';

export function AlertsHistoryTab({
  summary,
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
  const [expandedId, setExpandedId] = useState<string | null>(null);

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

  const filtersActive =
    storeFilter !== 'all' || typeFilter !== 'all' || outcomeFilter !== 'all' || from || to;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <p className="max-w-xl text-[13px] leading-relaxed text-[color:var(--t1)]/80">
          {summary.headline ||
            `${summary.resolution_rate_within_window}% resolved within 14 days · avg ${summary.avg_days_to_resolution} days`}
          {' · '}
          {summary.recurrence_headline || `${summary.recurrence_rate}% recurrence`}
        </p>
        <p className="text-[12.5px] text-[color:var(--t2)]">
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">
            {filtered.length}
          </span>{' '}
          of {records.length} records
        </p>
      </div>

      <div className="space-y-3">
        <CardHeading
          icon={History}
          iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
          title="Alerts history"
          subtitle="Click a row for the full timeline"
        />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
              From
            </span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={DATE_INPUT}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
              To
            </span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={DATE_INPUT}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
              Store
            </span>
            <OwnerSelect
              value={storeFilter}
              onValueChange={setStoreFilter}
              options={[
                { value: 'all', label: 'All stores' },
                ...stores.map((s) => ({ value: s.id, label: s.name })),
              ]}
              size="sm"
              className="w-full"
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
              Type
            </span>
            <OwnerSelect
              value={typeFilter}
              onValueChange={setTypeFilter}
              options={[
                { value: 'all', label: 'All types' },
                ...alertTypes.map((t) => ({ value: t, label: t })),
              ]}
              size="sm"
              className="w-full"
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
              Outcome
            </span>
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
              className="w-full"
              searchPlaceholder={false}
            />
          </label>
        </div>

        {filtersActive ? (
          <div className="flex items-center justify-end">
            <button
              type="button"
              className="text-[12.5px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
              onClick={() => {
                setStoreFilter('all');
                setTypeFilter('all');
                setOutcomeFilter('all');
                setFrom('');
                setTo('');
              }}
            >
              Clear filters
            </button>
          </div>
        ) : null}

        <div className={OWNER_TABLE_SHELL_CLASS}>
          <div className={PEOPLE_TABLE_BODY_CLASS}>
            <Table className="min-w-[760px] text-left" containerClassName="overflow-visible">
              <TableHeader>
                <TeamTableHeadRow>
                  <TeamTableHeadCell>Date</TeamTableHeadCell>
                  <TeamTableHeadCell>Store</TeamTableHeadCell>
                  <TeamTableHeadCell>Type</TeamTableHeadCell>
                  <TeamTableHeadCell>Action</TeamTableHeadCell>
                  <TeamTableHeadCell>Outcome</TeamTableHeadCell>
                  <TeamTableHeadCell className="text-right">Days</TeamTableHeadCell>
                  <TeamTableHeadCell className="w-8">
                    <span className="sr-only">Expand</span>
                  </TeamTableHeadCell>
                </TeamTableHeadRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={7} className="p-0">
                      <PeopleEmptyState
                        icon={Inbox}
                        title={
                          records.length === 0
                            ? 'No alert history yet'
                            : 'No records match these filters'
                        }
                        detail={
                          records.length === 0
                            ? 'When you act on a digest flag or approve a request, it is logged here so you can see what happened and how long it took.'
                            : 'Adjust the date range, store, type, or outcome — or clear filters to see the full ledger.'
                        }
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  paged.slice.map((row, i) => {
                  const open = expandedId === row.id;
                  const outcomeStyle =
                    OUTCOME_STYLE[row.outcome] ?? OUTCOME_STYLE.expired_no_action;
                  return (
                    <Fragment key={row.id}>
                      <TeamTableDataRow
                        index={i}
                        className={cn(
                          'cursor-pointer select-none',
                          open && 'bg-[color:var(--s2)]/40',
                        )}
                        onClick={() => setExpandedId(open ? null : row.id)}
                      >
                        <TeamTableCell className="tabular-nums text-[color:var(--t2)]">
                          {new Date(row.date).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </TeamTableCell>
                        <TeamTableCell className="font-medium text-[color:var(--t1)]">
                          {row.store_name || '—'}
                        </TeamTableCell>
                        <TeamTableCell>{row.alert_type}</TeamTableCell>
                        <TeamTableCell>
                          {OWNER_ACTION_LABEL[row.owner_action_taken] || row.owner_action_taken}
                        </TeamTableCell>
                        <TeamTableCell>
                          <span
                            className={cn(
                              'inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-medium',
                              outcomeStyle,
                            )}
                          >
                            {OUTCOME_LABEL[row.outcome] || row.outcome}
                          </span>
                        </TeamTableCell>
                        <TeamTableCell className="text-right font-semibold tabular-nums text-[color:var(--t1)]">
                          {row.days_open}
                        </TeamTableCell>
                        <TeamTableCell className="text-center">
                          <ChevronDown
                            className={cn(
                              'size-3.5 text-[color:var(--t3)] transition-transform',
                              open && 'rotate-180',
                            )}
                            aria-hidden
                          />
                        </TeamTableCell>
                      </TeamTableDataRow>
                      <TableRow className="hover:bg-transparent">
                        <TableCell colSpan={7} className="p-0">
                          <AnimatePresence initial={false}>
                            {open ? (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.15 }}
                                className="overflow-hidden"
                              >
                                <div className="space-y-4 border-b border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-5 py-5 sm:px-6">
                                  {row.detail?.headline ? (
                                    <div>
                                      <p className="text-[14px] font-semibold text-[color:var(--t1)]">
                                        {row.detail.headline}
                                      </p>
                                      {row.detail.detail_line ? (
                                        <p className="mt-1 text-[13px] text-[color:var(--t1)]/75">
                                          {row.detail.detail_line}
                                        </p>
                                      ) : null}
                                      {row.detail.trigger_explanation ? (
                                        <p className="mt-2 text-[12.5px] text-[color:var(--t2)]">
                                          <span className="font-medium text-[color:var(--t1)]">
                                            Why this surfaced ·{' '}
                                          </span>
                                          {row.detail.trigger_explanation}
                                        </p>
                                      ) : null}
                                    </div>
                                  ) : null}
                                  <AlertTimeline points={row.timeline || []} />
                                </div>
                              </motion.div>
                            ) : null}
                          </AnimatePresence>
                        </TableCell>
                      </TableRow>
                    </Fragment>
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
            className={OWNER_TABLE_PAGINATION_CLASS}
          />
        </div>
      </div>
    </div>
  );
}
