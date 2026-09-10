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
        {why ? <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{why}</p> : null}

        {stats && stats.length > 0 ? (
          <div className={`grid gap-2 ${stats.length === 1 ? 'grid-cols-1' : stats.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 dark:bg-[color:var(--s3)]"
              >
                <p className="text-[11px] text-[color:var(--t3)]">{stat.label}</p>
                <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-[color:var(--t1)]">
                  {stat.value}
                </p>
                {stat.hint ? <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">{stat.hint}</p> : null}
              </div>
            ))}
          </div>
        ) : null}

        {totalRows === 0 ? (
          <p className="rounded-lg border border-dashed border-[color:var(--line2)] px-3 py-3 text-[13px] text-[color:var(--t3)]">
            {empty}
          </p>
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

        {footer ? (
          <p className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3 text-[12px] leading-relaxed text-[color:var(--t2)] dark:bg-[color:var(--s3)]">
            {footer}
          </p>
        ) : null}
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
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
          {title}
          <span className="ml-2 tabular-nums text-[color:var(--t2)]">{count}</span>
        </h3>
        {hint ? <p className="text-[11px] text-[color:var(--t3)]">{hint}</p> : null}
      </div>
      {count === 0 ? (
        <p className="rounded-lg border border-dashed border-[color:var(--line2)] px-3 py-3 text-[13px] text-[color:var(--t3)]">
          None in this bucket.
        </p>
      ) : (
        <div className="space-y-1.5">{children}</div>
      )}
    </section>
  );
}

function KpiRow({ item }: { item: OwnerKpiListItem }) {
  const interactive = typeof item.onSelect === 'function';
  const className =
    'flex w-full items-center justify-between gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 text-left dark:bg-[color:var(--s3)]';
  const body = <KpiItemCopy item={item} />;
  if (interactive) {
    return (
      <button
        type="button"
        onClick={item.onSelect}
        className={`${className} transition-colors hover:border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] dark:hover:border-[color:rgba(255,255,255,0.18)]`}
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
