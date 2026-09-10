'use client';

import { useCallback, useState } from 'react';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';

export type OwnerKpiListItem = {
  id: string;
  title: string;
  detail?: string;
  trailing?: string;
  onSelect?: () => void;
};

export function useOwnerKpiDrawer<T extends string>() {
  const [kind, setKind] = useState<T | null>(null);
  const toggle = useCallback((next: T) => {
    setKind((cur) => (cur === next ? null : next));
  }, []);
  const clear = useCallback(() => setKind(null), []);
  return { kind, toggle, clear };
}

export function OwnerKpiBreakdownDrawer({
  open,
  onClose,
  title,
  subtitle,
  items,
  empty = 'Nothing in this bucket.',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  items: OwnerKpiListItem[];
  empty?: string;
}) {
  return (
    <OwnerSideDrawer open={open} onClose={onClose} title={title} subtitle={subtitle} widthClassName="max-w-xl">
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[color:var(--line2)] px-3 py-3 text-[13px] text-[color:var(--t3)]">
          {empty}
        </p>
      ) : (
        <div className="space-y-1.5">
          {items.map((item) => {
            const interactive = typeof item.onSelect === 'function';
            const className =
              'flex w-full items-center justify-between gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 text-left dark:bg-[color:var(--s3)]';
            if (interactive) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onSelect}
                  className={`${className} transition-colors hover:border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] dark:hover:border-[color:rgba(255,255,255,0.18)]`}
                >
                  <KpiItemCopy item={item} />
                </button>
              );
            }
            return (
              <div key={item.id} className={className}>
                <KpiItemCopy item={item} />
              </div>
            );
          })}
        </div>
      )}
    </OwnerSideDrawer>
  );
}

function KpiItemCopy({ item }: { item: OwnerKpiListItem }) {
  return (
    <>
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">{item.title}</p>
        {item.detail ? (
          <p className="truncate text-[11px] text-[color:var(--t3)]">{item.detail}</p>
        ) : null}
      </div>
      {item.trailing ? (
        <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
          {item.trailing}
        </span>
      ) : null}
    </>
  );
}
