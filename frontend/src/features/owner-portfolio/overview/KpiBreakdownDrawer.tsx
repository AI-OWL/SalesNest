'use client';

import { useMemo, type ReactNode } from 'react';
import type { PortfolioRisk, StoreSnapshot } from '@/features/owner-portfolio/api';
import { formatUsdCompact, formatUsdExact } from './storeSort';
import { OwnerSideDrawer } from './OwnerSideDrawer';
import { cn } from '@/lib/utils';

export type KpiDrawerKind = 'on_fire' | 'risk_impact' | 'rooftops' | null;

function bucketStores(stores: StoreSnapshot[]) {
  const ready = stores.filter((s) => !s.data_insufficient);
  const profitMaking = ready.filter((s) => s.revenue_vs_target_pct >= 100);
  const nearTarget = ready.filter(
    (s) => s.revenue_vs_target_pct >= 85 && s.revenue_vs_target_pct < 100,
  );
  const lossMaking = ready.filter((s) => s.revenue_vs_target_pct < 85);
  const onFire = ready.filter((s) => s.health_band === 'red');
  const watch = ready.filter((s) => s.health_band === 'yellow');
  const healthy = ready.filter((s) => s.health_band === 'green');
  const gathering = stores.filter((s) => s.data_insufficient);
  return { profitMaking, nearTarget, lossMaking, onFire, watch, healthy, gathering, ready };
}

function StoreMiniRow({
  store,
  trailing,
  onOpen,
}: {
  store: StoreSnapshot;
  trailing: string;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(store.dealership_id)}
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 text-left transition-colors hover:border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] dark:bg-[color:var(--s3)] dark:hover:border-[color:rgba(255,255,255,0.18)]"
    >
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">
          {store.dealership_name}
        </p>
        <p className="truncate text-[11px] text-[color:var(--t3)]">
          {[store.city, store.region].filter(Boolean).join(', ') || store.region}
          {' · '}health {store.health_score}
        </p>
      </div>
      <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
        {trailing}
      </span>
    </button>
  );
}

function Group({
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

export function KpiBreakdownDrawer({
  kind,
  stores,
  risks,
  onClose,
  onOpenStore,
}: {
  kind: KpiDrawerKind;
  stores: StoreSnapshot[];
  risks: PortfolioRisk[];
  onClose: () => void;
  onOpenStore: (id: string) => void;
}) {
  const buckets = useMemo(() => bucketStores(stores), [stores]);
  const openRisks = useMemo(
    () => risks.filter((r) => r.status !== 'resolved').sort((a, b) => b.impact_usd - a.impact_usd),
    [risks],
  );

  const meta =
    kind === 'on_fire'
      ? {
          title: 'Stores on fire',
          subtitle: 'Health under 50 — breakdown by severity and revenue pressure.',
        }
      : kind === 'risk_impact'
        ? {
            title: 'Open risk $ impact',
            subtitle: 'Where estimated dollars are exposed this week, by store and risk type.',
          }
        : kind === 'rooftops'
          ? {
              title: 'Rooftops tracked',
              subtitle: 'Profit-making vs loss-making vs watch — full portfolio division.',
            }
          : { title: '', subtitle: '' };

  return (
    <OwnerSideDrawer
      open={kind != null}
      onClose={onClose}
      title={meta.title}
      subtitle={meta.subtitle}
      widthClassName="max-w-xl"
    >
      {kind === 'on_fire' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'On fire', n: buckets.onFire.length },
              { label: 'Watch', n: buckets.watch.length },
              { label: 'Healthy', n: buckets.healthy.length },
            ].map((c) => (
              <div
                key={c.label}
                className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5"
              >
                <p className="text-[11px] text-[color:var(--t3)]">{c.label}</p>
                <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-[color:var(--t1)]">
                  {c.n}
                </p>
              </div>
            ))}
          </div>
          <Group title="Critical (health < 50)" count={buckets.onFire.length}>
            {buckets.onFire.map((s) => (
              <StoreMiniRow
                key={s.dealership_id}
                store={s}
                trailing={`${Math.round(s.revenue_vs_target_pct)}% tgt`}
                onOpen={onOpenStore}
              />
            ))}
          </Group>
          <Group title="Also on watch" count={buckets.watch.length} hint="Health 50–74">
            {buckets.watch.map((s) => (
              <StoreMiniRow
                key={s.dealership_id}
                store={s}
                trailing={`${Math.round(s.revenue_vs_target_pct)}% tgt`}
                onOpen={onOpenStore}
              />
            ))}
          </Group>
        </div>
      ) : null}

      {kind === 'risk_impact' ? (
        <div className="space-y-6">
          <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3">
            <p className="text-[11px] text-[color:var(--t3)]">Total open exposure</p>
            <p className="mt-1 text-[28px] font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
              {formatUsdExact(openRisks.reduce((s, r) => s + r.impact_usd, 0))}
            </p>
          </div>
          <Group title="By risk" count={openRisks.length}>
            {openRisks.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onOpenStore(r.dealership_id)}
                className="flex w-full items-start justify-between gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 text-left hover:border-[color:rgba(255,255,255,0.14)]"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[color:var(--t1)]">
                    {r.store_name} — {r.risk_type}
                  </p>
                  <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">{r.root_cause}</p>
                </div>
                <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
                  {formatUsdCompact(r.impact_usd)}
                </span>
              </button>
            ))}
          </Group>
        </div>
      ) : null}

      {kind === 'rooftops' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              {
                label: 'Profit-making',
                n: buckets.profitMaking.length,
                hint: '≥100% target',
              },
              {
                label: 'Near target',
                n: buckets.nearTarget.length,
                hint: '85–99%',
              },
              {
                label: 'Loss-making',
                n: buckets.lossMaking.length,
                hint: '<85% target',
              },
              {
                label: 'Gathering data',
                n: buckets.gathering.length,
                hint: 'New stores',
              },
            ].map((c) => (
              <div
                key={c.label}
                className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5"
              >
                <p className="text-[11px] text-[color:var(--t3)]">{c.label}</p>
                <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-[color:var(--t1)]">
                  {c.n}
                </p>
                <p className="text-[10px] text-[color:var(--t3)]">{c.hint}</p>
              </div>
            ))}
          </div>

          <Group
            title="Profit-making"
            count={buckets.profitMaking.length}
            hint="At or above revenue target"
          >
            {buckets.profitMaking.map((s) => (
              <StoreMiniRow
                key={s.dealership_id}
                store={s}
                trailing={formatUsdCompact(s.revenue_mtd)}
                onOpen={onOpenStore}
              />
            ))}
          </Group>

          <Group title="Near target" count={buckets.nearTarget.length}>
            {buckets.nearTarget.map((s) => (
              <StoreMiniRow
                key={s.dealership_id}
                store={s}
                trailing={`${Math.round(s.revenue_vs_target_pct)}%`}
                onOpen={onOpenStore}
              />
            ))}
          </Group>

          <Group
            title="Loss-making / behind"
            count={buckets.lossMaking.length}
            hint="Under 85% of target"
          >
            {buckets.lossMaking.map((s) => (
              <StoreMiniRow
                key={s.dealership_id}
                store={s}
                trailing={`${Math.round(s.revenue_vs_target_pct)}%`}
                onOpen={onOpenStore}
              />
            ))}
          </Group>

          {buckets.gathering.length > 0 ? (
            <Group title="Gathering data" count={buckets.gathering.length}>
              {buckets.gathering.map((s) => (
                <StoreMiniRow
                  key={s.dealership_id}
                  store={s}
                  trailing="—"
                  onOpen={onOpenStore}
                />
              ))}
            </Group>
          ) : null}

          <p className={cn('text-[12px] text-[color:var(--t3)]')}>
            Click any store to open its full branch report.
          </p>
        </div>
      ) : null}
    </OwnerSideDrawer>
  );
}
