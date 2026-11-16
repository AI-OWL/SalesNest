'use client';

import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import type { StoreSnapshot } from '@/features/owner-portfolio/api';
import { cn } from '@/lib/utils';

export function PortfolioHealthBanner({
  store,
  onOpenStore,
}: {
  store: StoreSnapshot | null;
  onOpenStore: (id: string) => void;
}) {
  if (!store || store.data_insufficient) return null;
  const watch = store.health_band === 'yellow' || (store.health_score >= 50 && store.health_score < 75);
  const onFire = store.health_band === 'red' || store.health_score < 50;
  if (!watch && !onFire) return null;

  const bandLabel = onFire ? 'on fire' : 'in the yellow band';

  return (
    <div
      className="flex flex-col gap-3 rounded-[14px] border border-[color:color-mix(in_oklab,var(--a)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_8%,var(--s1))] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
      role="status"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--a)_16%,var(--s1))] text-[color:var(--a)]">
          <AlertTriangle className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">1 store needs your attention</p>
          <p className="mt-0.5 text-sn-xs leading-snug text-[color:var(--t2)]">
            {store.dealership_name} is {bandLabel} at health {store.health_score}.{' '}
            {store.risk?.trim() || 'Review coaching signals and module progress.'}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onOpenStore(store.dealership_id)}
        className="inline-flex shrink-0 items-center justify-center rounded-[10px] bg-[color:var(--blue)] px-3.5 py-2 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
      >
        Open store
      </button>
    </div>
  );
}