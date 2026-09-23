'use client';

import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Building2,
  Check,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { bandLabel, type BranchCatalogCard } from './priority';

export function BranchCard({
  card,
  selected,
  onSelect,
}: {
  card: BranchCatalogCard;
  selected: boolean;
  onSelect: () => void;
}) {
  const { dealership: d, metrics, band, reasons } = card;
  const place = [d.location_city, d.location_region].filter(Boolean).join(', ');

  const ring =
    band === 'critical'
      ? 'border-[color:var(--r)]/35'
      : band === 'watch'
        ? 'border-[color:var(--a)]/35'
        : 'border-[color:var(--line2)]';

  const badge =
    band === 'critical'
      ? 'bg-[color:var(--rt)] text-[color:var(--r)]'
      : band === 'watch'
        ? 'bg-[color:var(--at)] text-[color:var(--a)]'
        : band === 'new'
          ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
          : 'bg-[color:var(--gt)] text-[color:var(--g)]';

  return (
    <motion.button
      type="button"
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.99 }}
      onClick={onSelect}
      className={cn(
        'flex w-full flex-col overflow-hidden rounded-2xl border bg-[color:var(--s3)] text-left',
        'shadow-[0_4px_24px_rgba(0,0,0,0.35)] transition-[border-color,box-shadow]',
        ring,
        selected
          ? 'border-[color:var(--blue)] ring-2 ring-[color:var(--blue)]/35'
          : 'hover:border-[color:rgba(255,255,255,0.16)]',
      )}
    >
      <div className="flex items-start justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4">
        <span
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)]',
            band === 'critical'
              ? 'bg-[color:var(--rt)] text-[color:var(--r)]'
              : band === 'watch'
                ? 'bg-[color:var(--at)] text-[color:var(--a)]'
                : 'bg-[color:var(--s1)] text-[color:var(--blue)]',
          )}
        >
          {band === 'critical' ? (
            <ShieldAlert className="size-5" aria-hidden />
          ) : band === 'watch' ? (
            <AlertTriangle className="size-5" aria-hidden />
          ) : (
            <Building2 className="size-5" aria-hidden />
          )}
        </span>
        <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-semibold', badge)}>
          {bandLabel(band)}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-4 px-5 py-4">
        <div>
          <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[color:var(--t1)]">
            {d.name}
          </h3>
          <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-[color:rgba(255,255,255,0.72)]">
            <MapPin className="size-3.5 shrink-0 text-[color:rgba(255,255,255,0.55)]" aria-hidden />
            {[d.brand, place].filter(Boolean).join(' · ') || 'Location not set'}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-[color:rgba(255,255,255,0.1)] bg-[color:var(--s1)] px-3 py-3.5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[color:rgba(255,255,255,0.55)]">
              Hires
            </p>
            <p className="mt-1 text-[17px] font-bold tabular-nums text-[color:var(--t1)]">
              {metrics?.active_new_hires ?? 0}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[color:rgba(255,255,255,0.55)]">
              Modules
            </p>
            <p className="mt-1 text-[17px] font-bold tabular-nums text-[color:var(--t1)]">
              {metrics ? `${Math.round(metrics.module_completion_pct)}%` : '0'}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[color:rgba(255,255,255,0.55)]">
              Ready
            </p>
            <p className="mt-1 text-[17px] font-bold tabular-nums text-[color:var(--t1)]">
              {metrics?.avg_onboarding_days != null ? `${metrics.avg_onboarding_days}d` : '0'}
            </p>
          </div>
        </div>

        {reasons.length > 0 && band !== 'healthy' ? (
          <ul className="space-y-1.5">
            {reasons.map((r) => (
              <li key={r} className="text-[13px] leading-snug text-[color:rgba(255,255,255,0.7)]">
                · {r}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-[color:rgba(255,255,255,0.7)]">
            On track across training metrics
          </p>
        )}

        <span
          className={cn(
            'mt-auto inline-flex h-10 items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold',
            selected
              ? 'bg-[color:var(--blue)] text-white'
              : 'bg-[color:var(--s1)] text-[color:var(--t1)]',
          )}
        >
          {selected ? (
            <>
              <Check className="size-3.5" aria-hidden />
              Selected — see insight
            </>
          ) : (
            'View branch insight'
          )}
        </span>
      </div>
    </motion.button>
  );
}
