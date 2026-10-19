'use client';

import { AlertTriangle, CircleCheck, CircleDot, Eye } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  SNAPSHOT_HEALTH_ORDER,
  snapshotHealthLabel,
  type SnapshotFilters,
  type SnapshotHealthKey,
} from './storeSort';

const PILL_BASE = cn(
  'inline-flex h-9 items-center gap-1.5 rounded-[10px] border px-3 text-sn-sm font-medium transition-colors',
);

function HealthPillIcon({ band }: { band: SnapshotHealthKey }) {
  switch (band) {
    case 'red':
      return <AlertTriangle className="size-3.5 text-[color:var(--r)]" aria-hidden />;
    case 'yellow':
      return <Eye className="size-3.5 text-[color:var(--a)]" aria-hidden />;
    case 'green':
      return <CircleCheck className="size-3.5 text-[color:var(--g)]" aria-hidden />;
    case 'gathering':
      return <CircleDot className="size-3.5 text-[color:var(--t3)]" aria-hidden />;
  }
}

export function SnapshotHealthPills({
  filters,
  onChange,
  healthCounts,
  className,
}: {
  filters: SnapshotFilters;
  onChange: (next: SnapshotFilters) => void;
  healthCounts: Record<SnapshotHealthKey, number>;
  className?: string;
}) {
  const all = filters.health.length === 0;

  function toggle(key: SnapshotHealthKey) {
    const set = new Set(filters.health);
    if (set.has(key)) set.delete(key);
    else set.add(key);
    onChange({ ...filters, health: [...set] });
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} role="group" aria-label="Health band">
      <button
        type="button"
        onClick={() => onChange({ ...filters, health: [] })}
        className={cn(
          PILL_BASE,
          all
            ? 'border-[color:var(--blue)]/40 bg-[color:var(--sn-nav-active-bg)] text-[color:var(--sn-nav-active-fg)]'
            : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
        )}
        aria-pressed={all}
      >
        All stores
      </button>
      {SNAPSHOT_HEALTH_ORDER.map((key) => {
        const active = filters.health.includes(key);
        const count = healthCounts[key];
        if (count === 0 && !active) return null;
        return (
          <button
            key={key}
            type="button"
            onClick={() => toggle(key)}
            className={cn(
              PILL_BASE,
              active
                ? 'border-[color:var(--blue)]/40 bg-[color:var(--sn-nav-active-bg)] text-[color:var(--sn-nav-active-fg)]'
                : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
            )}
            aria-pressed={active}
          >
            <HealthPillIcon band={key} />
            <span>{snapshotHealthLabel(key)}</span>
            <span className="tabular-nums text-[color:var(--t3)]">{count}</span>
          </button>
        );
      })}
    </div>
  );
}
