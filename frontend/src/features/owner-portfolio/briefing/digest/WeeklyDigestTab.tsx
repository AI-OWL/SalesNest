'use client';

import { useMemo, useState } from 'react';
import { Inbox, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import {
  PEOPLE_TABLE_PAGE_SIZE,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { cn } from '@/lib/utils';
import type {
  BriefingEntry,
  BriefingStore,
  DigestAction,
  PositiveHighlight,
  TopicCategory,
} from '../api';
import { BriefingFiltersBar, BriefingTabShell } from '../BriefingTabShell';
import { BRIEFING_PAGINATION_CLASS, TOPIC_META } from '../shared';
import { DigestEntryCard } from './DigestEntryCard';

const TOPICS = Object.keys(TOPIC_META) as TopicCategory[];
const STATUS_OPTS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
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
      const hay =
        `${e.headline} ${e.detail_line} ${e.trigger_explanation} ${e.store_name}`.toLowerCase();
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
  weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));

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
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [storeFilter, setStoreFilter] = useState<string>('all');

  const filtered = useMemo(() => {
    const storeIds = storeFilter === 'all' ? new Set<string>() : new Set([storeFilter]);
    const topics =
      topicFilter === 'all' ? new Set<string>() : new Set<string>([topicFilter]);
    return clientFilter(entries, { storeIds, topics, status, query });
  }, [entries, storeFilter, topicFilter, status, query]);

  const paged = usePeoplePagedRows(filtered, PEOPLE_TABLE_PAGE_SIZE);
  const pageGroups = useMemo(() => groupClient(paged.slice), [paged.slice]);
  const filtersActive = topicFilter !== 'all' || storeFilter !== 'all' || query || status !== 'all';

  const clearFilters = () => {
    setTopicFilter('all');
    setStoreFilter('all');
    setQuery('');
    setStatus('all');
  };

  return (
    <div className="space-y-4">
      <BriefingFiltersBar>
        <div className="relative w-full min-w-0 sm:max-w-[16rem]">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
            aria-hidden
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search flags"
            className="h-9 w-full rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s3)] pl-8 text-sn-sm shadow-none"
            aria-label="Search digest entries"
          />
        </div>
        <OwnerSelect
          value={storeFilter}
          onValueChange={setStoreFilter}
          size="sm"
          ariaLabel="Store"
          className="w-full min-w-[9rem] sm:w-auto"
          options={[
            { value: 'all', label: 'All stores' },
            ...stores.map((s) => ({ value: s.id, label: s.name })),
          ]}
        />
        <OwnerSelect
          value={status}
          onValueChange={(v) => setStatus(v as (typeof STATUS_OPTS)[number]['id'])}
          size="sm"
          ariaLabel="Status"
          className="w-full min-w-[8rem] sm:w-auto"
          options={STATUS_OPTS.map((s) => ({ value: s.id, label: s.label }))}
        />
        <OwnerSelect
          value={topicFilter}
          onValueChange={setTopicFilter}
          size="sm"
          ariaLabel="Topic"
          className="w-full min-w-[8rem] sm:w-auto"
          options={[
            { value: 'all', label: 'All topics' },
            ...TOPICS.map((t) => ({ value: t, label: TOPIC_META[t].label })),
          ]}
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
            <span className="font-semibold tabular-nums text-[color:var(--t2)]">{unreadCount}</span> unread
          </p>
        )}
      </BriefingFiltersBar>

      <BriefingTabShell>
      {positiveHighlight?.text ? (
        <p className="border-b border-[color:var(--line2)] px-4 py-3.5 text-sn-sm leading-relaxed text-[color:var(--t1)] sm:px-5">
          <span className="font-semibold text-[color:var(--g)]">Bright spot</span>
          {positiveHighlight.store_name ? (
            <span className="text-[color:var(--t2)]"> · {positiveHighlight.store_name}</span>
          ) : null}
          <span className="text-[color:var(--t2)]"> — </span>
          {positiveHighlight.text}
        </p>
      ) : null}

      {filtered.length === 0 ? (
        <PeopleEmptyState
          icon={filtersActive ? Search : Inbox}
          title={filtersActive ? 'No flags match these filters' : 'Your digest is clear'}
          detail={
            filtersActive
              ? 'Try another store, topic, or search.'
              : 'New flags appear when stores need attention.'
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
      ) : (
        <div>
          {pageGroups.map((g, gi) => (
            <section key={g.label} aria-label={g.label} className={cn(gi > 0 && 'mt-2')}>
              <div className="flex items-baseline gap-2 px-4 pb-1 pt-4 sm:px-5">
                <h3 className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
                  {g.label}
                </h3>
                <span className="text-sn-xs tabular-nums text-[color:var(--t3)]">{g.entries.length}</span>
              </div>
              {g.entries.map((entry) => (
                <DigestEntryCard
                  key={entry.id}
                  entry={entry}
                  pending={actingId === entry.id}
                  onAct={(action) => onAct(entry.id, action)}
                />
              ))}
            </section>
          ))}
          {paged.totalPages > 1 ? (
            <DataTablePagination
              currentPage={paged.page}
              totalPages={paged.totalPages}
              totalItems={paged.totalItems}
              itemsPerPage={paged.pageSize}
              onPageChange={paged.setPage}
              className={BRIEFING_PAGINATION_CLASS}
            />
          ) : null}
        </div>
      )}
      </BriefingTabShell>
    </div>
  );
}