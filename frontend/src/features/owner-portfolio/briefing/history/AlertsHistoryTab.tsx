'use client';

import { Fragment, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { SETTINGS_INPUT_CLASS } from '@/components/settings/settingsFormTokens';
import type {
  AlertHistoryRecord,
  AlertsHistorySummary,
  BriefingStore,
} from '../api';
import { OUTCOME_LABEL, OWNER_ACTION_LABEL } from '../shared';
import { AlertTimeline } from './AlertTimeline';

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

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[13px] text-[color:var(--t2)]"
        role="status"
        aria-label="Alerts history summary"
      >
        <span className="font-semibold text-[color:var(--t1)]">
          {summary.headline ||
            `${summary.resolution_rate_within_window}% resolved within 14 days · avg ${summary.avg_days_to_resolution} days`}
        </span>
        <span className="text-[color:var(--t3)]">·</span>
        <span>{summary.recurrence_headline || `${summary.recurrence_rate}% recurrence`}</span>
      </div>

      <div className="space-y-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3 sm:px-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              From
            </span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={SETTINGS_INPUT_CLASS}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              To
            </span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={SETTINGS_INPUT_CLASS}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Store
            </span>
            <select
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
              className={SETTINGS_INPUT_CLASS}
            >
              <option value="all">All stores</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Alert type
            </span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className={SETTINGS_INPUT_CLASS}
            >
              <option value="all">All types</option>
              {alertTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Outcome
            </span>
            <select
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value)}
              className={SETTINGS_INPUT_CLASS}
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
      </div>

      <div className="overflow-x-auto rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)]">
        <table className="w-full min-w-[840px] border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-[color:var(--line2)] text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              <th className="px-4 py-3">Date</th>
              <th className="px-3 py-3">Store</th>
              <th className="px-3 py-3">Alert Type</th>
              <th className="px-3 py-3">Owner Action Taken</th>
              <th className="px-3 py-3">Outcome</th>
              <th className="px-3 py-3 text-right">Days Open</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-[color:var(--t3)]">
                  No alert history matches these filters.
                </td>
              </tr>
            ) : (
              filtered.map((row) => {
                const open = expandedId === row.id;
                return (
                  <Fragment key={row.id}>
                    <tr
                      className={cn(
                        'cursor-pointer border-b border-[color:var(--line2)] transition-colors hover:bg-[color:var(--s2)]',
                        open && 'bg-[color:var(--s2)]',
                      )}
                      onClick={() => setExpandedId(open ? null : row.id)}
                    >
                      <td className="px-4 py-3 tabular-nums text-[color:var(--t2)]">
                        {new Date(row.date).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-3 py-3 font-medium text-[color:var(--t1)]">
                        {row.store_name || '—'}
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--t2)]">
                          {row.alert_type}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-[color:var(--t2)]">
                        {OWNER_ACTION_LABEL[row.owner_action_taken] || row.owner_action_taken}
                      </td>
                      <td className="px-3 py-3 text-[color:var(--t2)]">
                        {OUTCOME_LABEL[row.outcome] || row.outcome}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-[color:var(--t1)]">
                        {row.days_open}
                      </td>
                    </tr>
                    <tr className="border-b border-[color:var(--line2)]">
                      <td colSpan={6} className="p-0">
                        <AnimatePresence initial={false}>
                          {open ? (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.18 }}
                              className="overflow-hidden"
                            >
                              <div className="space-y-4 bg-[color:var(--s2)] px-4 py-4 sm:px-6">
                                {row.detail?.headline ? (
                                  <div>
                                    <p className="text-[14px] font-semibold text-[color:var(--t1)]">
                                      {row.detail.headline}
                                    </p>
                                    {row.detail.detail_line ? (
                                      <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                                        {row.detail.detail_line}
                                      </p>
                                    ) : null}
                                    {row.detail.trigger_explanation ? (
                                      <p className="mt-2 text-[12px] text-[color:var(--t2)]">
                                        <span className="font-semibold text-[color:var(--t1)]">
                                          Why you saw this:{' '}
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
    </div>
  );
}
