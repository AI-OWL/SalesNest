'use client';

import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import type { DnaContentItem, DnaDiff, DnaSummary } from '../api';
import { CATEGORY_LABELS } from '../shared';
import {
  DnaItemCard,
  StoreCustomizationsPanel,
  VersionHistoryPanel,
} from './DnaItemCard';

const CATEGORIES = ['product', 'persona', 'objection', 'competitive'] as const;

export function DnaManagerTab({
  summary,
  items,
  restoring,
  onRestore,
  onDiff,
  diff,
}: {
  summary: DnaSummary;
  items: DnaContentItem[];
  restoring: boolean;
  onRestore: (itemId: string, versionId: string) => void;
  onDiff: (itemId: string, fromId: string, toId: string) => void;
  diff: DnaDiff | null;
}) {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number] | 'all'>('all');
  const [staleOnly, setStaleOnly] = useState(false);
  const [versionsItem, setVersionsItem] = useState<DnaContentItem | null>(null);
  const [customsItem, setCustomsItem] = useState<DnaContentItem | null>(null);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (
        staleOnly &&
        !['stale', 'aging', 'gap'].includes(String(item.freshness_status))
      ) {
        return false;
      }
      return true;
    });
  }, [items, category, staleOnly]);

  const flagged = summary.stale_count + summary.aging_count;

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[13px] text-[color:var(--t2)]"
        role="status"
      >
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">
          {summary.total_count} DNA sections
        </span>
        {CATEGORIES.map((c) => (
          <span key={c} className="tabular-nums">
            <span className="text-[color:var(--t3)]">{CATEGORY_LABELS[c]} </span>
            <span className="font-medium text-[color:var(--t1)]">
              {summary.counts_by_category[c] ?? 0}
            </span>
          </span>
        ))}
        <span>
          Freshness{' '}
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">
            {summary.freshness_pct}%
          </span>{' '}
          current
        </span>
        <button
          type="button"
          onClick={() => {
            setStaleOnly(true);
            setCategory('all');
          }}
          className="ml-auto rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 py-1 text-[12px] font-semibold tabular-nums text-[color:var(--t1)] hover:border-[color:var(--a)]"
        >
          {flagged} flagged stale / aging
        </button>
      </div>

      <div
        role="tablist"
        aria-label="DNA categories"
        className="flex flex-wrap gap-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={category === 'all'}
          onClick={() => setCategory('all')}
          className={cn(
            'rounded-lg px-3 py-1.5 text-[12px] font-semibold',
            category === 'all'
              ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
              : 'text-[color:var(--t2)]',
          )}
        >
          All
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            aria-selected={category === c}
            onClick={() => setCategory(c)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-[12px] font-semibold',
              category === c
                ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                : 'text-[color:var(--t2)]',
            )}
          >
            {CATEGORY_LABELS[c]}
          </button>
        ))}
        {staleOnly ? (
          <button
            type="button"
            onClick={() => setStaleOnly(false)}
            className="ml-auto rounded-lg px-3 py-1.5 text-[12px] font-medium text-[color:var(--a)]"
          >
            Clear stale filter
          </button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-8 text-center text-[13px] text-[color:var(--t3)]">
          No DNA sections match this filter.
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <DnaItemCard
              key={item.id}
              item={item}
              onVersions={() => setVersionsItem(item)}
              onCustomizations={() => setCustomsItem(item)}
            />
          ))}
        </div>
      )}

      {versionsItem ? (
        <VersionHistoryPanel
          item={versionsItem}
          restoring={restoring}
          diff={diff}
          onClose={() => setVersionsItem(null)}
          onRestore={(versionId) => onRestore(versionsItem.id, versionId)}
          onDiff={(fromId, toId) => onDiff(versionsItem.id, fromId, toId)}
        />
      ) : null}
      {customsItem ? (
        <StoreCustomizationsPanel item={customsItem} onClose={() => setCustomsItem(null)} />
      ) : null}
    </div>
  );
}
