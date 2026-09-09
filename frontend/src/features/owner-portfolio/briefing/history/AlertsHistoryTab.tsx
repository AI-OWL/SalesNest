'use client';

import { Fragment, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, History } from 'lucide-react';
import { CardHeading } from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  TeamTableCell,
  TeamTableHeadCell,
  teamTableDataRowClass,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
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

const SELECT =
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

      <PeoplePanel padded={false} className="overflow-hidden">
        <div className="border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
          <CardHeading
            icon={History}
            iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
            title="Alerts history"
            subtitle="Click a row for the full timeline"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 border-b border-[color:var(--line2)] px-5 py-3.5 sm:px-6 lg:grid-cols-5">
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
              From
            </span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={SELECT}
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
              className={SELECT}
            />
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
              Store
            </span>
            <select
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              className={SELECT}
            >
              <option value="all">All stores</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
              Type
            </span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className={SELECT}
            >
              <option value="all">All types</option>
              {alertTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
              Outcome
            </span>
            <select
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value)}
              className={SELECT}
            >
              <option value="all">All outcomes</option>
              {Object.entries(OUTCOME_LABEL).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {filtersActive ? (
          <div className="flex items-center justify-end border-b border-[color:var(--line2)] px-5 py-2 sm:px-6">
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

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[color:var(--line2)]">
                <TeamTableHeadCell>Date</TeamTableHeadCell>
                <TeamTableHeadCell>Store</TeamTableHeadCell>
                <TeamTableHeadCell>Type</TeamTableHeadCell>
                <TeamTableHeadCell>Action</TeamTableHeadCell>
                <TeamTableHeadCell>Outcome</TeamTableHeadCell>
                <TeamTableHeadCell className="text-right">Days</TeamTableHeadCell>
                <TeamTableHeadCell className="w-8">
                  <span className="sr-only">Expand</span>
                </TeamTableHeadCell>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-14 text-center text-[13px] text-[color:var(--t3)] sm:px-6"
                  >
                    No alert history matches these filters.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const open = expandedId === row.id;
                  const outcomeStyle =
                    OUTCOME_STYLE[row.outcome] ?? OUTCOME_STYLE.expired_no_action;
                  return (
                    <Fragment key={row.id}>
                      <tr
                        className={cn(
                          teamTableDataRowClass(),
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
                      </tr>
                      <tr>
                        <td colSpan={7} className="p-0">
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
                        </td>
                      </tr>
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </PeoplePanel>
    </div>
  );
}
