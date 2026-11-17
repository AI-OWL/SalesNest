'use client';

import { ArrowRight, CheckCircle2 } from 'lucide-react';
import type { StoreSnapshot } from '@/features/owner-portfolio/api';
import {
  OWNER_TABLE_SHELL_CLASS,
  TeamTableCell,
  TeamTableDataRow,
  TeamTableHeadCell,
  TeamTableHeadRow,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { Table, TableBody, TableHeader } from '@/components/ui/animated-table';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { SnapshotHealthBadge } from './StoreSnapshotCard';
import { snapshotHealthKey } from './storeSort';
import { cn } from '@/lib/utils';

function bandLabel(store: StoreSnapshot): string {
  if (store.data_insufficient) return 'Gathering';
  const key = snapshotHealthKey(store);
  if (key === 'red') return 'On fire';
  if (key === 'yellow') return 'Watch';
  return 'Healthy';
}

export function pickAttentionStores(stores: StoreSnapshot[], limit = 5): StoreSnapshot[] {
  return [...stores]
    .filter((s) => !s.data_insufficient && (s.health_band === 'red' || s.health_band === 'yellow'))
    .sort((a, b) => a.health_score - b.health_score)
    .slice(0, limit);
}

export function PortfolioHealthAttentionPanel({
  stores,
  onOpenStore,
  onScrollAllStores,
}: {
  stores: StoreSnapshot[];
  onOpenStore: (id: string) => void;
  onScrollAllStores: () => void;
}) {
  const rows = pickAttentionStores(stores);

  return (
    <section
      className={cn(OWNER_TABLE_SHELL_CLASS, 'flex min-h-[280px] flex-col')}
      aria-label="Stores needing attention"
    >
      <div className="border-b border-[color:var(--line2)] px-4 py-3.5 sm:px-5">
        <h2 className="text-sn-sm font-semibold text-[color:var(--t1)]">Stores needing attention</h2>
      </div>
      {rows.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <PeopleEmptyState
            icon={CheckCircle2}
            title="All stores look steady"
            detail="Nothing in the watch or on-fire band. Keep an eye on module completion in All stores below."
          />
        </div>
      ) : (
        <Table className="text-left" containerClassName="overflow-visible">
          <TableHeader>
            <TeamTableHeadRow>
              <TeamTableHeadCell>Store</TeamTableHeadCell>
              <TeamTableHeadCell>Why</TeamTableHeadCell>
              <TeamTableHeadCell className="text-right">Next</TeamTableHeadCell>
            </TeamTableHeadRow>
          </TableHeader>
          <TableBody>
            {rows.map((store, i) => (
              <TeamTableDataRow key={store.dealership_id} index={i}>
                <TeamTableCell>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[color:var(--t1)]">{store.dealership_name}</p>
                    {store.manager_name ? (
                      <p className="truncate text-sn-xs text-[color:var(--t3)]">{store.manager_name}</p>
                    ) : (
                      <p className="text-sn-xs text-[color:var(--t3)]">No manager yet</p>
                    )}
                  </div>
                </TeamTableCell>
                <TeamTableCell>
                  <span className="inline-flex items-center gap-2 text-sn-sm">
                    <SnapshotHealthBadge score={store.health_score} compact />
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                        store.health_band === 'red'
                          ? 'bg-[color:var(--rt)] text-[color:var(--r)]'
                          : 'bg-[color:var(--at)] text-[color:var(--a)]',
                      )}
                    >
                      {bandLabel(store)}
                    </span>
                  </span>
                </TeamTableCell>
                <TeamTableCell className="text-right">
                  <button
                    type="button"
                    onClick={() => onOpenStore(store.dealership_id)}
                    className="inline-flex items-center gap-1 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
                  >
                    Review
                    <ArrowRight className="size-3.5" aria-hidden />
                  </button>
                </TeamTableCell>
              </TeamTableDataRow>
            ))}
          </TableBody>
        </Table>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--line2)] px-4 py-3 text-sn-sm sm:px-5">
        <button
          type="button"
          onClick={onScrollAllStores}
          className="inline-flex items-center gap-1 font-semibold text-[color:var(--blue)] hover:underline"
        >
          Open all stores
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </section>
  );
}