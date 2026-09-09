'use client';

import { motion } from 'framer-motion';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Minus,
  User,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { StoreSnapshot } from '@/features/owner-portfolio/api';
import { formatUsdCompact, managerInitials } from './storeSort';

function TrendRow({ delta }: { delta: number }) {
  const abs = Math.abs(delta);
  if (delta > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-[color:var(--t2)]">
        <ArrowUpRight className="size-3.5 shrink-0 opacity-70" aria-hidden />
        <span>7-day</span>
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">+{abs}%</span>
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-[color:var(--t2)]">
        <ArrowDownRight className="size-3.5 shrink-0 opacity-70" aria-hidden />
        <span>7-day</span>
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">−{abs}%</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-[color:var(--t3)]">
      <Minus className="size-3.5 shrink-0" aria-hidden />
      <span>7-day 0%</span>
    </span>
  );
}

function RevenueBar({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(pct, 100));
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
          vs target
        </span>
        <span className="text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
          {Math.round(pct)}%
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
        <div
          className="h-full rounded-full bg-[color:var(--blue)]/70"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

function HealthBadge({ score, insufficient }: { score: number; insufficient?: boolean }) {
  if (insufficient) {
    return (
      <div
        className="flex size-11 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)]"
        aria-label="Gathering data"
      >
        <span className="text-[11px] text-[color:var(--t3)]">—</span>
      </div>
    );
  }
  const atRisk = score < 50;
  return (
    <div
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-full border tabular-nums',
        'border-[color:var(--line2)] bg-[color:var(--s3)]',
      )}
      aria-label={`Health score ${score}`}
    >
      <span
        className={cn(
          'text-[15px] font-bold leading-none',
          atRisk ? 'text-[color:var(--r)]' : 'text-[color:var(--t1)]',
        )}
      >
        {score}
      </span>
    </div>
  );
}

export function StoreSnapshotCard({
  store,
  index,
  onOpen,
}: {
  store: StoreSnapshot;
  index: number;
  onOpen: () => void;
}) {
  const dnaDays = store.dna_days_ago ?? null;
  const place = [store.city, store.region].filter(Boolean).join(', ') || store.region;

  return (
    <motion.button
      type="button"
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.02, 0.16), duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.995 }}
      onClick={onOpen}
      className={cn(
        'group flex w-full flex-col overflow-hidden rounded-xl border text-left',
        /* Elevated surface — readable on dark page bg, not greyed-out */
        'border-[color:var(--line2)] bg-[color:var(--s2)]',
        'shadow-[0_2px_14px_rgba(0,0,0,0.2)]',
        'transition-[border-color,box-shadow] hover:border-[color:rgba(255,255,255,0.16)] hover:shadow-[0_8px_24px_rgba(0,0,0,0.28)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
      )}
    >
      <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {store.dealership_name}
            </h3>
            {store.is_new ? (
              <span className="shrink-0 rounded-md bg-[color:var(--bt)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                New
              </span>
            ) : null}
          </div>
          <p className="mt-1 truncate text-[12px] text-[color:var(--t2)]">{place}</p>
        </div>
        <HealthBadge score={store.health_score} insufficient={store.data_insufficient} />
      </div>

      <div className="space-y-3 border-t border-[color:var(--line2)] px-4 py-3">
        {store.data_insufficient ? (
          <p className="text-[13px] leading-snug text-[color:var(--t2)]">
            Gathering data — check back in {store.days_until_ready ?? 7} days.
          </p>
        ) : (
          <>
            <TrendRow delta={store.trend_7d} />
            <div className="grid grid-cols-2 gap-3">
              <RevenueBar pct={store.revenue_vs_target_pct} />
              <div>
                <p className="mb-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  Flagged
                </p>
                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
                  <User className="size-3.5 text-[color:var(--t3)]" aria-hidden />
                  {store.flagged_reps}
                </span>
                <p className="mt-1 text-[12px] font-medium text-[color:var(--t2)]">
                  {formatUsdCompact(store.revenue_mtd)} MTD
                </p>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-[color:var(--line2)] bg-[color:var(--s3)]/40 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--s1)] text-[9px] font-semibold text-[color:var(--t2)]"
            aria-hidden
          >
            {managerInitials(store.manager_name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12px] text-[color:var(--t1)]">
              {store.manager_name || 'No manager assigned'}
            </p>
            {dnaDays != null ? (
              <p className="truncate text-[11px] text-[color:var(--t3)]">
                DNA {dnaDays === 0 ? 'today' : `${dnaDays}d ago`}
              </p>
            ) : null}
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[color:var(--blue)]">
          Report
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
    </motion.button>
  );
}
