'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SETTINGS_INPUT_CLASS } from '@/components/settings/settingsFormTokens';
import { A_META } from '@/components/analytics/analyticsUi';
import type { BriefingEntry, BriefingStore, DigestAction, PositiveHighlight, TopicCategory } from '../api';
import { TOPIC_META } from '../shared';
import { DigestEntryCard } from './DigestEntryCard';

const TOPICS = Object.keys(TOPIC_META) as TopicCategory[];
const STATUS_OPTS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread only' },
  { id: 'snoozed', label: 'Snoozed' },
] as const;

function clientFilter(
  entries: BriefingEntry[],
  opts: {
    storeIds: Set<string>;
    topics: Set<string>;
    status: string;
    query: string;
  },
): BriefingEntry[] {
  const q = opts.query.trim().toLowerCase();
  return entries.filter((e) => {
    if (opts.storeIds.size && !opts.storeIds.has(e.store_id)) return false;
    if (opts.topics.size && !opts.topics.has(e.topic_category)) return false;
    if (opts.status === 'unread' && (e.read_status !== 'unread' || e.is_snoozed)) return false;
    if (opts.status === 'snoozed' && !e.is_snoozed) return false;
    if (opts.status === 'all' && e.is_snoozed) return false;
    if (q) {
      const hay = `${e.headline} ${e.detail_line} ${e.trigger_explanation}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function groupClient(entries: BriefingEntry[]): { label: string; entries: BriefingEntry[] }[] {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7)); // Monday

  const buckets: Record<string, BriefingEntry[]> = {
    Today: [],
    Yesterday: [],
    'This week': [],
    Earlier: [],
  };
  for (const e of entries) {
    const d = new Date(e.timestamp);
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    if (day.getTime() === today.getTime()) buckets.Today.push(e);
    else if (day.getTime() === yesterday.getTime()) buckets.Yesterday.push(e);
    else if (day >= weekStart) buckets['This week'].push(e);
    else buckets.Earlier.push(e);
  }
  return Object.entries(buckets)
    .filter(([, rows]) => rows.length)
    .map(([label, rows]) => ({ label, entries: rows }));
}

export function WeeklyDigestTab({
  entries,
  stores,
  unreadCount,
  positiveHighlight,
  onAct,
  actingId,
}: {
  entries: BriefingEntry[];
  stores: BriefingStore[];
  unreadCount: number;
  positiveHighlight?: PositiveHighlight | null;
  onAct: (entryId: string, action: DigestAction) => void;
  actingId?: string | null;
}) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<(typeof STATUS_OPTS)[number]['id']>('all');
  const [topics, setTopics] = useState<Set<string>>(new Set());
  const [storeFilter, setStoreFilter] = useState<string>('all');

  const filtered = useMemo(() => {
    const storeIds = storeFilter === 'all' ? new Set<string>() : new Set([storeFilter]);
    return clientFilter(entries, {
      storeIds,
      topics,
      status,
      query,
    });
  }, [entries, storeFilter, topics, status, query]);

  const groups = useMemo(() => groupClient(filtered), [filtered]);
  const visibleUnread = filtered.filter((e) => e.read_status === 'unread' && !e.is_snoozed).length;

  const toggleTopic = (t: string) => {
    setTopics((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[color:var(--t2)]">
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">
            {visibleUnread || unreadCount} unread
          </span>
          <span className="text-[color:var(--t3)]"> · curated for you this week</span>
        </p>
      </div>

      <div className="space-y-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3 sm:px-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search digest…"
              className={cn(SETTINGS_INPUT_CLASS, 'pl-9')}
              aria-label="Search digest entries"
            />
          </div>
          <select
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            className={cn(SETTINGS_INPUT_CLASS, 'w-full sm:w-auto sm:min-w-[11rem]')}
            aria-label="Filter by store"
          >
            <option value="all">All stores</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <div
            className="flex flex-wrap gap-0.5 rounded-lg bg-[color:var(--s3)] p-0.5"
            role="group"
            aria-label="Status filter"
          >
            {STATUS_OPTS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStatus(s.id)}
                className={cn(
                  'rounded-md px-2.5 py-1.5 text-[12px] font-semibold transition-colors',
                  status === s.id
                    ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {TOPICS.map((t) => {
            const on = topics.has(t);
            const meta = TOPIC_META[t];
            return (
              <button
                key={t}
                type="button"
                onClick={() => toggleTopic(t)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                  on
                    ? meta.chip
                    : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {meta.label}
              </button>
            );
          })}
          {(topics.size > 0 || storeFilter !== 'all' || query || status !== 'all') && (
            <button
              type="button"
              className="ml-auto text-[12px] font-medium text-[color:var(--t3)] hover:text-[color:var(--t1)]"
              onClick={() => {
                setTopics(new Set());
                setStoreFilter('all');
                setQuery('');
                setStatus('all');
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-10 text-center">
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">
            Nothing new to flag this week — all stores are tracking normally.
          </p>
          {positiveHighlight ? (
            <p className={cn(A_META, 'mt-2 text-[color:var(--g)]')}>{positiveHighlight.text}</p>
          ) : (
            <p className={cn(A_META, 'mt-2')}>A quiet week is good news.</p>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.label} aria-label={g.label}>
              <div className="mb-2 flex items-center gap-3">
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
                  {g.label}
                </h4>
                <div className="h-px flex-1 bg-[color:var(--line2)]" />
              </div>
              <ul className="space-y-2.5">
                {g.entries.map((entry) => (
                  <li key={entry.id}>
                    <DigestEntryCard
                      entry={entry}
                      pending={actingId === entry.id}
                      onAct={(action) => onAct(entry.id, action)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
