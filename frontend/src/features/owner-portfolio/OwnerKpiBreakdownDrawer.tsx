'use client';

import { useCallback, useState, type ReactNode } from 'react';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';

export type OwnerKpiListItem = {
  id: string;
  title: string;
  detail?: string;
  trailing?: string;
  onSelect?: () => void;
};

export type OwnerKpiStat = {
  label: string;
  value: string;
  hint?: string;
};

export type OwnerKpiGroup = {
  title: string;
  count?: number;
  hint?: string;
  items: OwnerKpiListItem[];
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
  why,
  stats,
  groups,
  items,
  empty = 'Nothing in this bucket.',
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  why?: string;
  stats?: OwnerKpiStat[];
  groups?: OwnerKpiGroup[];
  items?: OwnerKpiListItem[];
  empty?: string;
  footer?: string;
}) {
  const sections = groups?.length
    ? groups
    : items
      ? [{ title: '', count: items.length, items }]
      : [];
  const totalRows = sections.reduce((n, g) => n + g.items.length, 0);

  return (
    <OwnerSideDrawer open={open} onClose={onClose} title={title} subtitle={subtitle} widthClassName="max-w-xl">
      <div className="space-y-6">
        {why ? <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">{why}</p> : null}

        {stats && stats.length > 0 ? (
          <dl className="border-y border-[color:var(--line2)]">
            {stats.map((stat) => (
              <div key={stat.label} className="flex items-start justify-between gap-4 py-3">
                <dt className="text-sn-sm text-[color:var(--t2)]">
                  {stat.label}
                  {stat.hint ? <span className="mt-0.5 block text-sn-xs text-[color:var(--t3)]">{stat.hint}</span> : null}
                </dt>
                <dd className="shrink-0 text-sn-sm font-medium tabular-nums text-[color:var(--t1)]">{stat.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        {totalRows === 0 ? (
          <p className="text-sn-sm text-[color:var(--t2)]">{empty}</p>
        ) : (
          <div className="space-y-6">
            {sections.map((group) =>
              group.title ? (
                <KpiGroup key={group.title} title={group.title} count={group.count ?? group.items.length} hint={group.hint}>
                  {group.items.map((item) => (
                    <KpiRow key={item.id} item={item} />
                  ))}
                </KpiGroup>
              ) : (
                <div key="flat" className="space-y-1.5">
                  {group.items.map((item) => (
                    <KpiRow key={item.id} item={item} />
                  ))}
                </div>
              ),
            )}
          </div>
        )}

        {footer ? <p className="text-sn-sm leading-relaxed text-[color:var(--t1)]">{footer}</p> : null}
      </div>
    </OwnerSideDrawer>
  );
}

function KpiGroup({
  title,
  count,
  hint,
  children,
}: {
  title: string;
  count: number;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sn-sm font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
          {title}
          <span className="ml-2 tabular-nums font-medium text-[color:var(--t2)]">{count}</span>
        </h3>
        {hint ? <p className="text-sn-xs text-[color:var(--t3)]">{hint}</p> : null}
      </div>
      {count === 0 ? (
        <p className="text-sn-sm text-[color:var(--t2)]">None in this group.</p>
      ) : (
        <div className="divide-y divide-[color:var(--line2)] border-y border-[color:var(--line2)]">{children}</div>
      )}
    </section>
  );
}

function KpiRow({ item }: { item: OwnerKpiListItem }) {
  const interactive = typeof item.onSelect === 'function';
  const className =
    'flex w-full items-center justify-between gap-3 py-3 text-left';
  const body = <KpiItemCopy item={item} />;
  if (interactive) {
    return (
      <button
        type="button"
        onClick={item.onSelect}
        className={`${className} transition-colors hover:text-[color:var(--t1)]`}
      >
        {body}
      </button>
    );
  }
  return <div className={className}>{body}</div>;
}

function KpiItemCopy({ item }: { item: OwnerKpiListItem }) {
  return (
    <>
      <div className="min-w-0">
        <p className="truncate text-sn-sm font-medium text-[color:var(--t1)]">{item.title}</p>
        {item.detail ? (
          <p className="truncate text-sn-xs text-[color:var(--t3)]">{item.detail}</p>
        ) : null}
      </div>
      {item.trailing ? (
        <span className="shrink-0 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
          {item.trailing}
        </span>
      ) : null}
    </>
  );
}
