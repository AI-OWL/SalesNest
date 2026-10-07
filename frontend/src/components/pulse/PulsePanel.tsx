'use client';

import { PulseCard } from '@/components/pulse/PulseCard';
import type { PulseItem } from '@/features/pulse/api';

export function PulsePanel({
  title,
  subtitle,
  items,
  emptyStateCopy,
  kind,
  loading,
}: {
  title: string;
  subtitle?: string;
  items: PulseItem[];
  emptyStateCopy: string;
  kind: 'market' | 'store';
  loading: boolean;
}) {
  return (
    <section className="rounded-2xl bg-[color:var(--s2)] p-4">
      <h2 className="text-lg font-bold text-[color:var(--t1)]">{title}</h2>
      {subtitle ? <p className="mt-1 text-sm text-[color:var(--t2)]">{subtitle}</p> : null}
      {loading && items.length === 0 ? null : items.length === 0 ? (
        <p className="mt-3 text-sm leading-relaxed text-[color:var(--t2)]">{emptyStateCopy}</p>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          {items.map((item) => (
            <PulseCard key={item.id} item={item} kind={kind} />
          ))}
        </div>
      )}
    </section>
  );
}
