'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Minus,
  User,
  UserPlus,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { OWNER_KPI_ZERO, OWNER_TABLE_EMPTY } from '@/features/owner-portfolio/ownerKpiDisplay';
import type { StoreSnapshot } from '@/features/owner-portfolio/api';
import { inviteManagerHref, managerInitials } from './storeSort';

function TrendRow({ delta }: { delta: number }) {
  const abs = Math.abs(delta);
  if (delta > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sn-xs text-[color:var(--t2)]">
        <ArrowUpRight className="size-3.5 shrink-0 text-[color:var(--g)]" aria-hidden />
        <span>7 day</span>
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">+{abs}%</span>
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sn-xs text-[color:var(--t2)]">
        <ArrowDownRight className="size-3.5 shrink-0 text-[color:var(--r)]" aria-hidden />
        <span>7 day</span>
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">−{abs}%</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sn-xs text-[color:var(--t3)]">
      <Minus className="size-3.5 shrink-0" aria-hidden />
      <span>7 day 0%</span>
    </span>
  );
}

export function SnapshotModuleBar({ pct, className }: { pct: number; className?: string }) {
  return (
    <div className={className}>
      <CompletionBar pct={pct} hideLabel />
    </div>
  );
}

function CompletionBar({ pct, hideLabel }: { pct: number; hideLabel?: boolean }) {
  const clamped = Math.max(0, Math.min(pct, 100));
  const tone =
    pct < 50 ? 'bg-[color:var(--r)]' : pct < 75 ? 'bg-[color:var(--a)]' : 'bg-[color:var(--blue)]';
  return (
    <div>
      {hideLabel ? null : (
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            modules
          </span>
          <span className="text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
            {Math.round(pct)}%
          </span>
        </div>
      )}
      <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
        <div className={cn('h-full rounded-full transition-[width]', tone)} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

export function SnapshotHealthBadge({
  score,
  insufficient,
  compact,
}: {
  score: number;
  insufficient?: boolean;
  /** Table rows use a slightly smaller score. */
  compact?: boolean;
}) {
  if (insufficient) {
    return (
      <span className="text-sn-sm text-[color:var(--t3)]" aria-label="Still gathering data, not yet scored">
        {compact ? OWNER_TABLE_EMPTY : OWNER_KPI_ZERO}
      </span>
    );
  }
  const atRisk = score < 50;
  const watch = score >= 50 && score < 75;
  return (
    <span
      className={cn(
        'shrink-0 font-bold tabular-nums leading-none',
        compact ? 'text-sn-base' : 'text-sn-lg',
        atRisk
          ? 'text-[color:var(--r)]'
          : watch
            ? 'text-[color:var(--a)]'
            : 'text-[color:var(--g)]',
      )}
      aria-label={`Health score ${score}`}
    >
      {score}
    </span>
  );
}

function HealthBadge(props: { score: number; insufficient?: boolean }) {
  return <SnapshotHealthBadge {...props} />;
}

export function StoreSnapshotCard({
  store,
  index,
  onOpen,
  healthSubline,
}: {
  store: StoreSnapshot;
  index: number;
  onOpen: () => void;
  healthSubline?: string;
}) {
  const dnaDays = store.dna_days_ago ?? null;
  const place = [store.city, store.region].filter(Boolean).join(', ') || store.region;

  return (
    <motion.button
      type="button"
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.03, 0.2), duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.995 }}
      onClick={onOpen}
      className={cn(
        'group flex w-full flex-col gap-3.5 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4 text-left',
        'dark:border-[color:rgba(255,255,255,0.12)] dark:bg-[color:var(--s3)]',
        'transition-[border-color,background-color] hover:border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] hover:bg-[color:color-mix(in_oklab,var(--blue)_4%,var(--s2))]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {store.dealership_name}
            </h3>
            {store.is_new ? (
              <span className="shrink-0 rounded-md bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] px-1.5 py-0.5 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                New
              </span>
            ) : null}
          </div>
          <p className="mt-1 truncate text-sn-xs text-[color:var(--t2)]">{place}</p>
        </div>
        <HealthBadge score={store.health_score} insufficient={store.data_insufficient} />
      </div>

      <div className="space-y-3">
        {store.data_insufficient ? (
          <p className="text-sn-sm text-[color:var(--t2)]">Gathering data. Not scored yet.</p>
        ) : (
          <>
            {healthSubline ? (
              <p className="text-sn-sm font-medium text-[color:var(--t2)]">{healthSubline}</p>
            ) : null}
            <TrendRow delta={store.trend_7d} />
            <div className="grid grid-cols-2 gap-3">
              <CompletionBar pct={store.module_completion_pct} />
              <div>
                <p className="mb-1.5 text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                  Flagged
                </p>
                <span className="inline-flex items-center gap-1.5 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
                  <User className="size-3.5 text-[color:var(--t3)]" aria-hidden />
                  {store.flagged_reps}
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-[color:var(--line2)] pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-sn-xs font-semibold text-[color:var(--t2)]"
            aria-hidden
          >
            {managerInitials(store.manager_name)}
          </span>
          <div className="min-w-0">
            {store.manager_name?.trim() ? (
              <p className="truncate text-sn-xs text-[color:var(--t1)]">{store.manager_name}</p>
            ) : (
              <Link
                href={inviteManagerHref(store.dealership_id)}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex max-w-full items-center gap-1 truncate text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
              >
                <UserPlus className="size-3 shrink-0" aria-hidden />
                Invite manager
              </Link>
            )}
            {dnaDays != null ? (
              <p className="truncate text-sn-xs text-[color:var(--t3)]">
                DNA {dnaDays === 0 ? 'today' : `${dnaDays}d ago`}
              </p>
            ) : null}
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 text-sn-xs font-semibold text-[color:var(--blue)]">
          Report
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
    </motion.button>
  );
}
