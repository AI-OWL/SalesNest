'use client';

import { useMemo, useState } from 'react';
import { Inbox, Search, ThumbsUp } from 'lucide-react';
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
import { BRIEFING_CHIP, BRIEFING_CHIP_OFF, BRIEFING_CHIP_ON, TOPIC_META } from '../shared';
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
  const [topics, setTopics] = useState<Set<string>>(new Set());
  const [storeFilter, setStoreFilter] = useState<string>('all');

  const filtered = useMemo(() => {
    const storeIds = storeFilter === 'all' ? new Set<string>() : new Set([storeFilter]);
    return clientFilter(entries, { storeIds, topics, status, query });
  }, [entries, storeFilter, topics, status, query]);

  const paged = usePeoplePagedRows(filtered, PEOPLE_TABLE_PAGE_SIZE);
  const pageGroups = useMemo(() => groupClient(paged.slice), [paged.slice]);
  const visibleUnread = filtered.filter((e) => e.read_status === 'unread' && !e.is_snoozed).length;
  const filtersActive = topics.size > 0 || storeFilter !== 'all' || query || status !== 'all';

  const toggleTopic = (t: string) => {
    setTopics((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="max-w-xl text-[13px] leading-relaxed text-[color:var(--t1)]/80">
        Flags for this week. Review, act, or snooze.
      </p>

      {positiveHighlight?.text ? (
        <div className="flex items-start gap-3 rounded-xl bg-[color:color-mix(in_oklab,var(--g)_6%,transparent)] px-5 py-4 ring-1 ring-[color:color-mix(in_oklab,var(--g)_20%,var(--line2))]">
          <ThumbsUp className="mt-0.5 size-4 shrink-0 text-[color:var(--g)]" aria-hidden />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[color:var(--g)]">
              Bright spot
              {positiveHighlight.store_name ? ` · ${positiveHighlight.store_name}` : null}
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t1)]">
              {positiveHighlight.text}
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative w-full min-w-[180px] sm:max-w-[240px]">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
                aria-hidden
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search digest"
                className="h-9 rounded-xl border-[color:var(--line2)] bg-[color:var(--s3)] pl-8 text-[13px] shadow-none"
                aria-label="Search digest entries"
              />
            </div>
            <OwnerSelect
              value={storeFilter}
              onValueChange={setStoreFilter}
              size="sm"
              ariaLabel="Filter by store"
              className="w-auto min-w-[140px]"
              options={[
                { value: 'all', label: 'All stores' },
                ...stores.map((s) => ({ value: s.id, label: s.name })),
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Status">
            {STATUS_OPTS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStatus(s.id)}
                className={cn(
                  BRIEFING_CHIP,
                  status === s.id ? BRIEFING_CHIP_ON : BRIEFING_CHIP_OFF,
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {TOPICS.map((t) => {
            const on = topics.has(t);
            const Icon = TOPIC_META[t].icon;
            return (
              <button
                key={t}
                type="button"
                onClick={() => toggleTopic(t)}
                className={cn(
                  BRIEFING_CHIP,
                  'gap-1.5',
                  on ? BRIEFING_CHIP_ON : BRIEFING_CHIP_OFF,
                )}
              >
                <Icon className="size-3.5 opacity-80" aria-hidden />
                {TOPIC_META[t].label}
              </button>
            );
          })}
          {filtersActive ? (
            <button
              type="button"
              className="ml-auto text-[12.5px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
              onClick={() => {
                setTopics(new Set());
                setStoreFilter('all');
                setQuery('');
                setStatus('all');
              }}
            >
              Clear filters
            </button>
          ) : (
            <p className="ml-auto text-[12.5px] text-[color:var(--t2)]">
              <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                {visibleUnread || unreadCount}
              </span>{' '}
              unread · {filtered.length} showing
            </p>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <PeopleEmptyState
          icon={filtersActive ? Search : Inbox}
          title={filtersActive ? 'No flags match these filters' : 'Your digest is clear'}
          detail={
            filtersActive
              ? 'Try another store, topic, or search. Clear filters to see every flag for this week.'
              : 'Flags appear when a store stalls training, DNA is thin, or managers have a coaching backlog. You are caught up until new Hatch activity lands.'
          }
          action={
            filtersActive ? (
              <button
                type="button"
                className="text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
                onClick={() => {
                  setTopics(new Set());
                  setStoreFilter('all');
                  setQuery('');
                  setStatus('all');
                }}
              >
                Clear filters
              </button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-5">
          {pageGroups.map((g) => (
            <section key={g.label} aria-label={g.label}>
              <div className="mb-2 flex items-baseline gap-2.5 px-0.5">
                <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">{g.label}</h2>
                <span className="text-[12px] tabular-nums text-[color:var(--t3)]">
                  {g.entries.length} {g.entries.length === 1 ? 'flag' : 'flags'}
                </span>
              </div>
              <div className="space-y-3">
                {g.entries.map((entry) => (
                  <DigestEntryCard
                    key={entry.id}
                    entry={entry}
                    pending={actingId === entry.id}
                    onAct={(action) => onAct(entry.id, action)}
                  />
                ))}
              </div>
            </section>
          ))}
          {paged.totalPages > 1 ? (
            <DataTablePagination
              currentPage={paged.page}
              totalPages={paged.totalPages}
              totalItems={paged.totalItems}
              itemsPerPage={paged.pageSize}
              onPageChange={paged.setPage}
              className="border-0 bg-transparent px-0"
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
