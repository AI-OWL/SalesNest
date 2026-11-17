'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, Inbox } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { usePeoplePagedRows } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { cn } from '@/lib/utils';
import type { ActionItem, BriefingStore, RequestType } from '../api';
import { BriefingFiltersBar, BriefingTabShell } from '../BriefingTabShell';
import { BRIEFING_PAGINATION_CLASS, BTN_PRIMARY, REQUEST_TYPE_META } from '../shared';
import { ActionItemCard } from './ActionItemCard';

const VIEW_OPTS = [
  { id: 'pending', label: 'Pending' },
  { id: 'decided', label: 'Decided' },
] as const;

/** Fixed “table” height ≈ five approval rows; page when total exceeds this. */
const APPROVALS_PAGE_SIZE = 5;
const APPROVALS_LIST_BODY_CLASS =
  'min-h-[min(420px,52vh)] max-h-[min(420px,52vh)] overflow-y-auto overflow-x-auto';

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
  const paged = usePeoplePagedRows(rows, APPROVALS_PAGE_SIZE);
  const showPagination = paged.totalItems > APPROVALS_PAGE_SIZE;
  const bulkable = pendingFiltered.filter((i) => i.is_bulk_approvable);
  const selectedBulkable = [...selected].filter((id) => bulkable.some((b) => b.id === id));
  const allBulkSelected =
    bulkable.length > 0 && selectedBulkable.length === bulkable.length;
  const filtersActive = typeFilter !== 'all' || storeFilter !== 'all';

  const clearFilters = () => {
    setTypeFilter('all');
    setStoreFilter('all');
  };

  return (
    <div className="space-y-4">
      <BriefingFiltersBar>
        <div
          className="inline-flex w-fit shrink-0 rounded-full bg-[color:var(--s2)] p-0.5 ring-1 ring-[color:var(--line2)]"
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
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sn-sm font-semibold transition-colors',
                  active
                    ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {v.label}
                <span className="tabular-nums text-sn-xs text-[color:var(--t3)]">{count}</span>
              </button>
            );
          })}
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
          value={typeFilter}
          onValueChange={setTypeFilter}
          size="sm"
          ariaLabel="Request type"
          className="w-full min-w-[9rem] sm:w-auto"
          options={TYPE_OPTS.map((t) => ({ value: t.id, label: t.label }))}
        />
        {filtersActive ? (
          <button
            type="button"
            className="text-sn-sm font-semibold text-[color:var(--blue)] hover:underline sm:ml-auto"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        ) : null}
      </BriefingFiltersBar>

      <BriefingTabShell
        contentClassName={showPagination ? 'flex min-h-0 flex-col' : undefined}
      >
      {view === 'pending' && bulkable.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--line2)] px-4 py-2.5 text-sn-sm sm:px-5">
          <span className="text-[color:var(--t2)]">
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">{bulkable.length}</span>{' '}
            low-risk
          </span>
          <button
            type="button"
            className="text-sn-sm font-medium text-[color:var(--blue)] hover:underline"
            onClick={() => {
              if (allBulkSelected) setSelected(new Set());
              else setSelected(new Set(bulkable.map((b) => b.id)));
            }}
          >
            {allBulkSelected ? 'Clear selection' : 'Select all'}
          </button>
          {selectedBulkable.length > 0 ? (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onBulkApprove(selectedBulkable);
                setSelected(new Set());
              }}
              className={cn(BTN_PRIMARY, 'ml-auto gap-1.5')}
            >
              <CheckCircle2 className="size-3.5" aria-hidden />
              Approve {selectedBulkable.length}
            </Button>
          ) : null}
        </div>
      ) : null}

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
              ? 'Try another type or store.'
              : view === 'pending' && decidedFiltered.length > 0
                ? 'Recent decisions are under Decided.'
                : 'Requests appear when stores need DNA or module changes.'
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
            ) : view === 'pending' && decidedFiltered.length > 0 ? (
              <button
                type="button"
                className="text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
                onClick={() => setView('decided')}
              >
                View decided
              </button>
            ) : null
          }
        />
      ) : (
        <>
          <div className={cn(showPagination && APPROVALS_LIST_BODY_CLASS)}>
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
          {showPagination ? (
            <DataTablePagination
              currentPage={paged.page}
              totalPages={paged.totalPages}
              totalItems={paged.totalItems}
              itemsPerPage={paged.pageSize}
              onPageChange={paged.setPage}
              className={cn(BRIEFING_PAGINATION_CLASS, 'mt-auto shrink-0')}
            />
          ) : null}
        </>
      )}
      </BriefingTabShell>
    </div>
  );
}