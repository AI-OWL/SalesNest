'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Dna } from 'lucide-react';
import {
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { cn } from '@/lib/utils';

const DNA_TABLE_ACTION_BTN = cn(
  SETTINGS_PRIMARY_BUTTON,
  'sn-table-primary-btn inline-flex h-8 shrink-0 items-center px-3 py-0 text-sn-xs font-semibold sm:text-sn-sm',
);
import type { DnaContentItem, DnaDiff, DnaSummary } from '../api';
import {
  CATEGORY_LABELS,
  FRESHNESS_META,
  formatRelativeDate,
  trainingDnaOwnerCopy,
} from '../shared';
import { StoreCustomizationsPanel, VersionHistoryPanel } from './DnaItemCard';
import { DnaSectionDrawer } from './DnaSectionDrawer';

const CATEGORIES = ['product', 'persona', 'objection', 'competitive'] as const;

export function DnaManagerTab({
  summary,
  items,
  restoring,
  onRestore,
  onDiff,
  diff,
  onOpenDnaEditor,
}: {
  summary: DnaSummary;
  items: DnaContentItem[];
  restoring: boolean;
  onRestore: (itemId: string, versionId: string) => void;
  onDiff: (itemId: string, fromId: string, toId: string) => void;
  diff: DnaDiff | null;
  onOpenDnaEditor?: () => void;
}) {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number] | 'all'>('all');
  const [staleOnly, setStaleOnly] = useState(false);
  const [selectedItem, setSelectedItem] = useState<DnaContentItem | null>(null);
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

  const paged = usePeoplePagedRows(filtered);
  const flagged = summary.stale_count + summary.aging_count;
  const noSections = items.length === 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      {noSections ? (
        <PeopleEmptyState
          icon={Dna}
          title="No Company Information for this scope"
          detail="Finish Company Information on a branch, or switch branches in the header. Data comes from each rooftop's live DNA record."
          action={
            onOpenDnaEditor ? (
              <button
                type="button"
                onClick={onOpenDnaEditor}
                className="text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
              >
                Open Company Information editor
              </button>
            ) : (
              <Link
                href="/companydna"
                className="text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
              >
                Open Company Information editor
              </Link>
            )
          }
        />
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <p className="max-w-2xl text-sn-sm leading-relaxed text-[color:var(--t2)]">
          {noSections
            ? '0 sections in this portfolio scope'
            : `${summary.total_count} sections · ${summary.tracked_count === 0 ? '0' : summary.freshness_pct}% current`}
          {!noSections && flagged > 0 ? ` · ${flagged} need attention` : ''}
          {!noSections && summary.gap_count > 0 ? ` · ${summary.gap_count} gaps` : ''}
        </p>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1" role="tablist" aria-label="DNA categories">
          <button
            type="button"
            role="tab"
            aria-selected={category === 'all'}
            onClick={() => setCategory('all')}
            className={cn(
              'relative pb-1 text-sn-sm font-semibold transition-colors',
              category === 'all'
                ? 'text-[color:var(--t1)]'
                : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
            )}
          >
            All
            {category === 'all' ? (
              <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-[color:var(--blue)]" />
            ) : null}
          </button>
          {CATEGORIES.map((c) => {
            const active = category === c;
            return (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(c)}
                className={cn(
                  'relative pb-1 text-sn-sm font-semibold transition-colors',
                  active
                    ? 'text-[color:var(--t1)]'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {CATEGORY_LABELS[c]}
                {active ? (
                  <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-[color:var(--blue)]" />
                ) : null}
              </button>
            );
          })}
          {flagged > 0 ? (
            <button
              type="button"
              onClick={() => {
                setStaleOnly((v) => !v);
                if (!staleOnly) setCategory('all');
              }}
              className={cn(
                'ml-auto text-sn-sm font-semibold transition-colors',
                staleOnly
                  ? 'text-[color:var(--a)] underline'
                  : 'text-[color:var(--t2)] hover:text-[color:var(--a)]',
              )}
            >
              {staleOnly ? 'Showing flagged' : 'Flagged only'}
            </button>
          ) : null}
        </div>
      </div>

      {!noSections ? (
      <PeoplePagedTableShell
        icon={Dna}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title="Company Information"
        subtitle={
          staleOnly
            ? `${filtered.length} flagged · click a row for details`
            : `${filtered.length} of ${items.length} sections · click a row`
        }
        columns={
          <>
            <TeamTableHeadCell>Section</TeamTableHeadCell>
            <TeamTableHeadCell>Category</TeamTableHeadCell>
            <TeamTableHeadCell>Status</TeamTableHeadCell>
            <TeamTableHeadCell>Last edited</TeamTableHeadCell>
            <TeamTableHeadCell>Stores</TeamTableHeadCell>
            <TeamTableHeadCell className="text-right">Actions</TeamTableHeadCell>
          </>
        }
        colSpan={6}
        empty="No DNA sections match this filter."
        emptyContent={
          <PeopleEmptyState
            icon={Dna}
            title="Nothing matches"
            detail="Try another category, or clear the flagged filter."
          />
        }
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[860px]"
        scrollBody={false}
      >
        {paged.slice.map((item, i) => {
          const meta = FRESHNESS_META[item.freshness_status] ?? FRESHNESS_META.current;
          const { customized, total } = item.customization_summary;
          return (
            <TeamTableDataRow
              key={item.id}
              index={i}
              className="cursor-pointer"
              onClick={() => setSelectedItem(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedItem(item);
                }
              }}
              tabIndex={0}
              role="button"
              aria-label={`Open ${item.title}`}
            >
              <TeamTableCell>
                <span className="block font-medium text-[color:var(--t1)]">{item.title}</span>
                {item.freshness_reason ? (
                  <span className="mt-0.5 block max-w-[340px] truncate text-sn-xs font-normal text-[color:var(--t2)]">
                    {trainingDnaOwnerCopy(item.freshness_reason.detail)}
                  </span>
                ) : null}
              </TeamTableCell>
              <TeamTableCell className="text-[color:var(--t2)]">
                {CATEGORY_LABELS[item.category] ?? item.category}
              </TeamTableCell>
              <TeamTableCell>
                <span className={cn('inline-flex items-center gap-1.5 text-sn-sm font-medium', meta.text)}>
                  <span className={cn('size-1.5 rounded-full', meta.dot)} aria-hidden />
                  {meta.label}
                </span>
              </TeamTableCell>
              <TeamTableCell className="text-[color:var(--t2)]">
                {item.is_gap ? (
                  '0'
                ) : (
                  <>
                    {formatRelativeDate(item.last_edited_at)}
                    {item.last_edited_by ? (
                      <span className="mt-0.5 block text-sn-xs text-[color:var(--t3)]">
                        {item.last_edited_by}
                      </span>
                    ) : null}
                  </>
                )}
              </TeamTableCell>
              <TeamTableCell className="tabular-nums text-[color:var(--t2)]">
                {customized}/{total}
                {item.behind_master_count > 0 ? (
                  <span className="mt-0.5 block text-sn-xs text-[color:var(--a)]">
                    {item.behind_master_count} behind
                  </span>
                ) : null}
              </TeamTableCell>
              <TeamTableCell className="text-right">
                <div
                  className="inline-flex flex-wrap items-center justify-end gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => setVersionsItem(item)}
                    className={DNA_TABLE_ACTION_BTN}
                  >
                    History
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomsItem(item)}
                    className={DNA_TABLE_ACTION_BTN}
                  >
                    Stores
                  </button>
                  {item.pending_approval ? (
                    <Link
                      href={item.pending_approval.href}
                      onClick={(e) => e.stopPropagation()}
                      className={DNA_TABLE_ACTION_BTN}
                      title={trainingDnaOwnerCopy(item.pending_approval.reason)}
                    >
                      Approve
                    </Link>
                  ) : null}
                </div>
              </TeamTableCell>
            </TeamTableDataRow>
          );
        })}
      </PeoplePagedTableShell>
      ) : null}

      <DnaSectionDrawer
        item={selectedItem}
        open={selectedItem != null}
        onClose={() => setSelectedItem(null)}
        onOpenHistory={() => {
          if (selectedItem) setVersionsItem(selectedItem);
        }}
        onOpenStores={() => {
          if (selectedItem) setCustomsItem(selectedItem);
        }}
        onOpenDnaEditor={onOpenDnaEditor}
      />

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
