'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, Inbox, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import {
  OWNER_TABLE_PAGINATION_CLASS,
  OWNER_TABLE_SHELL_CLASS,
  PEOPLE_TABLE_PAGE_SIZE,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { cn } from '@/lib/utils';
import type { ActionItem, BriefingStore, RequestType } from '../api';
import {
  BRIEFING_CHIP,
  BRIEFING_CHIP_OFF,
  BRIEFING_CHIP_ON,
  BTN_PRIMARY,
  REQUEST_TYPE_META,
  requestTypeMeta,
} from '../shared';
import { ActionItemCard } from './ActionItemCard';

/** Shorter scroll region than generic people tables — cards are dense rows. */
const ACTION_ITEMS_LIST_CLASS =
  'max-h-[min(480px,56vh)] overflow-y-auto overflow-x-auto';

const VIEW_OPTS = [
  { id: 'pending', label: 'Pending' },
  { id: 'decided', label: 'Decided' },
] as const;

const TYPE_OPTS: { id: RequestType | 'all'; label: string }[] = [
  { id: 'all', label: 'All types' },
  { id: 'dna_update', label: REQUEST_TYPE_META.dna_update.label },
  { id: 'module_push', label: REQUEST_TYPE_META.module_push.label },
  { id: 'other', label: REQUEST_TYPE_META.other.label },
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

  const rows = view === 'pending' ? pendingFiltered : decidedFiltered;
  const paged = usePeoplePagedRows(rows, PEOPLE_TABLE_PAGE_SIZE);
  const bulkable = pendingFiltered.filter((i) => i.is_bulk_approvable);
  const selectedBulkable = [...selected].filter((id) => bulkable.some((b) => b.id === id));
  const allBulkSelected =
    bulkable.length > 0 && selectedBulkable.length === bulkable.length;
  const filtersActive = typeFilter !== 'all' || storeFilter !== 'all';

  const typeCounts = useMemo(() => {
    const source = view === 'pending' ? pending : recentlyDecided;
    const counts: Record<string, number> = {};
    for (const item of source) {
      counts[item.request_type] = (counts[item.request_type] || 0) + 1;
    }
    return counts;
  }, [view, pending, recentlyDecided]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <p className="max-w-xl text-[13px] leading-relaxed text-[color:var(--t1)]/80">
          Requests waiting on your call. Approve, decline, or clear low-risk items in bulk.
        </p>
        {view === 'pending' && pendingFiltered.length > 0 ? (
          <p className="text-[12.5px] text-[color:var(--t2)]">
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">
              {pendingFiltered.length}
            </span>{' '}
            pending
            {bulkable.length > 0 ? (
              <>
                {' '}
                ·{' '}
                <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                  {bulkable.length}
                </span>{' '}
                low-risk
              </>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="inline-flex w-fit rounded-full bg-[color:var(--s2)] p-1 ring-1 ring-[color:var(--line2)]"
            role="tablist"
            aria-label="Approval queue"
          >
            {VIEW_OPTS.map((v) => {
              const count = v.id === 'pending' ? pendingFiltered.length : decidedFiltered.length;
              const active = view === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setView(v.id);
                    setSelected(new Set());
                  }}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-all',
                    active
                      ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm ring-1 ring-[color:var(--line2)]'
                      : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {v.label}
                  <span
                    className={cn(
                      'tabular-nums text-[12px]',
                      active ? 'text-[color:var(--t2)]' : 'text-[color:var(--t3)]',
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <OwnerSelect
            value={storeFilter}
            onValueChange={setStoreFilter}
            size="sm"
            ariaLabel="Filter by store"
            className="w-full sm:w-auto sm:min-w-[180px]"
            options={[
              { value: 'all', label: 'All stores' },
              ...stores.map((s) => ({ value: s.id, label: s.name })),
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {TYPE_OPTS.map((t) => {
            const on = typeFilter === t.id;
            const count =
              t.id === 'all'
                ? view === 'pending'
                  ? pending.length
                  : recentlyDecided.length
                : typeCounts[t.id] || 0;
            if (t.id !== 'all' && count === 0 && !on) return null;
            const meta = t.id === 'all' ? null : requestTypeMeta(t.id);
            const Icon = meta?.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={cn(
                  BRIEFING_CHIP,
                  'gap-1.5',
                  on ? BRIEFING_CHIP_ON : BRIEFING_CHIP_OFF,
                )}
              >
                {Icon ? <Icon className="size-3.5 opacity-80" aria-hidden /> : null}
                {t.label}
                {t.id !== 'all' ? (
                  <span className="tabular-nums text-[11.5px] opacity-70">{count}</span>
                ) : null}
              </button>
            );
          })}
          {filtersActive ? (
            <button
              type="button"
              className="ml-auto text-[12.5px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
              onClick={() => {
                setTypeFilter('all');
                setStoreFilter('all');
              }}
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      {view === 'pending' && bulkable.length > 0 ? (
        <PeoplePanel
          className={cn(
            'py-3 transition-colors',
            selectedBulkable.length > 0
              ? 'border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_5%,transparent)]'
              : null,
          )}
        >
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_22%,transparent)]">
                <ShieldCheck className="size-4" aria-hidden />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[color:var(--t1)]">
                  {selectedBulkable.length > 0
                    ? `${selectedBulkable.length} selected`
                    : `${bulkable.length} low-risk ready`}
                </p>
                <p className="mt-0.5 text-[12.5px] text-[color:var(--t2)]">
                  Safe to approve together — no high-impact DNA changes.
                </p>
              </div>
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="text-[13px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
                onClick={() => {
                  if (allBulkSelected) setSelected(new Set());
                  else setSelected(new Set(bulkable.map((b) => b.id)));
                }}
              >
                {allBulkSelected ? 'Clear selection' : 'Select all low-risk'}
              </button>
              {selectedBulkable.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    onBulkApprove(selectedBulkable);
                    setSelected(new Set());
                  }}
                  className={cn(BTN_PRIMARY, 'gap-1.5')}
                >
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  Approve selected
                </Button>
              ) : null}
            </div>
          </div>
        </PeoplePanel>
      ) : null}

      <section className={OWNER_TABLE_SHELL_CLASS}>
        {rows.length === 0 ? (
          <PeopleEmptyState
            icon={view === 'pending' ? Inbox : CheckCircle2}
            title={
              filtersActive
                ? 'No requests match these filters'
                : view === 'decided'
                  ? 'No decisions yet'
                  : 'Nothing needs your approval'
            }
            detail={
              filtersActive
                ? 'Try another type or store. Clear filters to see the full queue.'
                : view === 'pending' && decidedFiltered.length > 0
                  ? 'The queue is clear. Recent approvals and declines are under Decided.'
                  : view === 'pending'
                    ? 'Suggestions appear when a store’s DNA is weak or missing, or when another rooftop has finished a Hatch module this store has not.'
                    : 'When you approve or decline a request, it is recorded here.'
            }
            action={
              filtersActive ? (
                <button
                  type="button"
                  className="text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
                  onClick={() => {
                    setTypeFilter('all');
                    setStoreFilter('all');
                  }}
                >
                  Clear filters
                </button>
              ) : view === 'pending' && decidedFiltered.length > 0 ? (
                <button
                  type="button"
                  className="text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
                  onClick={() => setView('decided')}
                >
                  View decided
                </button>
              ) : null
            }
          />
        ) : (
          <>
            <div className={ACTION_ITEMS_LIST_CLASS}>
              {paged.slice.map((item) => (
                <ActionItemCard
                  key={item.id}
                  item={item}
                  showCheckbox={view === 'pending'}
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
              ))}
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
          </>
        )}
      </section>
    </div>
  );
}
