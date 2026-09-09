'use client';

import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SETTINGS_INPUT_CLASS } from '@/components/settings/settingsFormTokens';
import type { ActionItem, BriefingStore, RequestType } from '../api';
import { REQUEST_TYPE_LABEL } from '../shared';
import { ActionItemCard } from './ActionItemCard';

const VIEW_OPTS = [
  { id: 'pending', label: 'Pending' },
  { id: 'decided', label: 'Recently Decided' },
  { id: 'all', label: 'All' },
] as const;

const TYPE_OPTS: { id: RequestType | 'all'; label: string }[] = [
  { id: 'all', label: 'All types' },
  { id: 'dna_update', label: REQUEST_TYPE_LABEL.dna_update },
  { id: 'module_push', label: REQUEST_TYPE_LABEL.module_push },
  { id: 'budget_suggestion', label: REQUEST_TYPE_LABEL.budget_suggestion },
  { id: 'other', label: REQUEST_TYPE_LABEL.other },
];

export function ActionItemsTab({
  pending,
  recentlyDecided,
  stores,
  onDecide,
  onBulkApprove,
  actingId,
}: {
  pending: ActionItem[];
  recentlyDecided: ActionItem[];
  stores: BriefingStore[];
  onDecide: (actionId: string, decision: 'approved' | 'declined') => void;
  onBulkApprove: (actionIds: string[]) => void;
  actingId?: string | null;
}) {
  const [view, setView] = useState<(typeof VIEW_OPTS)[number]['id']>('pending');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [storeFilter, setStoreFilter] = useState('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [decidedOpen, setDecidedOpen] = useState(false);

  const pendingFiltered = useMemo(() => {
    return pending.filter((i) => {
      if (typeFilter !== 'all' && i.request_type !== typeFilter) return false;
      if (storeFilter !== 'all' && i.store_id !== storeFilter) return false;
      return true;
    });
  }, [pending, typeFilter, storeFilter]);
  const decidedFiltered = useMemo(() => {
    return recentlyDecided.filter((i) => {
      if (typeFilter !== 'all' && i.request_type !== typeFilter) return false;
      if (storeFilter !== 'all' && i.store_id !== storeFilter) return false;
      return true;
    });
  }, [recentlyDecided, typeFilter, storeFilter]);

  const bulkable = pendingFiltered.filter((i) => i.is_bulk_approvable);
  const selectedBulkable = [...selected].filter((id) => bulkable.some((b) => b.id === id));

  const showPending = view === 'pending' || view === 'all';
  const showDecided = view === 'decided' || view === 'all';

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3 sm:px-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div
            className="flex flex-wrap gap-0.5 rounded-lg bg-[color:var(--s3)] p-0.5"
            role="group"
            aria-label="Queue view"
          >
            {VIEW_OPTS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setView(v.id);
                  if (v.id === 'decided') setDecidedOpen(true);
                }}
                className={cn(
                  'rounded-md px-2.5 py-1.5 text-[12px] font-semibold transition-colors',
                  view === v.id
                    ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className={cn(SETTINGS_INPUT_CLASS, 'w-full sm:w-auto sm:min-w-[10rem]')}
            aria-label="Filter by request type"
          >
            {TYPE_OPTS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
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
        </div>

        {bulkable.length > 0 && showPending ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--line2)] pt-3">
            <button
              type="button"
              className="text-[12px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
              onClick={() => {
                if (selectedBulkable.length === bulkable.length) {
                  setSelected(new Set());
                } else {
                  setSelected(new Set(bulkable.map((b) => b.id)));
                }
              }}
            >
              {selectedBulkable.length === bulkable.length ? 'Clear selection' : 'Select low-risk'}
            </button>
            <button
              type="button"
              disabled={selectedBulkable.length === 0}
              onClick={() => onBulkApprove(selectedBulkable)}
              className="rounded-[6px] bg-[color:var(--blue)] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
            >
              Approve selected ({selectedBulkable.length})
            </button>
            <span className="text-[11px] text-[color:var(--t3)]">
              Budget suggestions are never bulk-approvable.
            </span>
          </div>
        ) : null}
      </div>

      {showPending ? (
        pendingFiltered.length === 0 ? (
          <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-10 text-center">
            <p className="text-[15px] font-semibold text-[color:var(--t1)]">
              No pending approvals right now.
            </p>
            {decidedFiltered.length > 0 ? (
              <button
                type="button"
                className="mt-2 text-[13px] font-medium text-[color:var(--blue)] hover:underline"
                onClick={() => {
                  setView('decided');
                  setDecidedOpen(true);
                }}
              >
                View recently decided
              </button>
            ) : null}
          </div>
        ) : (
          <ul className="space-y-2.5">
            {pendingFiltered.map((item) => (
              <li key={item.id}>
                <ActionItemCard
                  item={item}
                  showCheckbox
                  selected={selected.has(item.id)}
                  pending={actingId === item.id}
                  onToggleSelect={() => {
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (next.has(item.id)) next.delete(item.id);
                      else next.add(item.id);
                      return next;
                    });
                  }}
                  onDecide={(d) => onDecide(item.id, d)}
                />
              </li>
            ))}
          </ul>
        )
      ) : null}

      {showDecided && decidedFiltered.length > 0 ? (
        <section className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
          <button
            type="button"
            className="flex w-full items-center justify-between px-4 py-3 text-left"
            onClick={() => setDecidedOpen((v) => !v)}
            aria-expanded={decidedOpen || view === 'decided'}
          >
            <span className="text-[13px] font-semibold text-[color:var(--t1)]">
              Recently decided ({decidedFiltered.length})
            </span>
            <ChevronDown
              className={cn(
                'size-4 text-[color:var(--t3)] transition-transform',
                (decidedOpen || view === 'decided') && 'rotate-180',
              )}
            />
          </button>
          {(decidedOpen || view === 'decided') && (
            <ul className="space-y-2.5 border-t border-[color:var(--line2)] px-3 py-3 sm:px-4">
              {decidedFiltered.map((item) => (
                <li key={item.id}>
                  <ActionItemCard item={item} onDecide={() => undefined} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
