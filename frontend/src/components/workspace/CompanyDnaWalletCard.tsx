'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HealthScores } from '@/types/companyDna';

type PillarScoreKey = 'product' | 'objections' | 'competitors' | 'icp';

const PILLARS: { key: PillarScoreKey; label: string }[] = [
  { key: 'product', label: 'Product' },
  { key: 'objections', label: 'Objections' },
  { key: 'competitors', label: 'Competitors' },
  { key: 'icp', label: 'Buyers' },
];

const TARGET_PCT = 80;

export type CompanyDnaWalletCardProps = {
  companyName: string;
  healthScores: HealthScores;
  onViewProfile: () => void;
  className?: string;
  /** Tighter spacing for the workspace column. */
  compact?: boolean;
};

export function CompanyDnaWalletCard({
  companyName,
  healthScores: hs,
  onViewProfile,
  className,
  compact = false,
}: CompanyDnaWalletCardProps) {
  const overall = Math.round(hs.overall ?? 0);
  const ptsToGoal = Math.max(0, TARGET_PCT - overall);
  const zeroCount = PILLARS.filter(({ key }) => ((hs[key] as number) ?? 0) === 0).length;
  const showNotice = zeroCount > 0;

  return (
    <section
      className={cn(
        'flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]',
        'h-full min-h-0 shadow-[0_1px_0_rgba(255,255,255,0.04)]',
        className,
      )}
      aria-label="Company DNA summary"
    >
      {/* Single slim chrome row */}
      <header
        className={cn(
          'flex shrink-0 items-center justify-between border-b border-[color:var(--line)] px-5',
          compact ? 'py-3' : 'py-3.5',
        )}
      >
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]">
          Company DNA
        </span>
        <button
          type="button"
          onClick={onViewProfile}
          className="text-[12px] font-medium text-[color:var(--t2)] underline decoration-transparent underline-offset-4 transition-colors hover:text-[color:var(--t1)] hover:decoration-[color:var(--line2)] focus-visible:rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
        >
          View full profile
        </button>
      </header>

      <div className={cn('flex min-h-0 flex-1 flex-col px-5', compact ? 'gap-5 pb-4 pt-4' : 'gap-6 pb-5 pt-5')}>
        {/* Completeness — flat block, no nested card */}
        <div>
          <h2 className="truncate text-[17px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)] sm:text-lg">
            {companyName || 'Your workspace'}
          </h2>
          <p className="mt-1 text-[13px] leading-snug text-[color:var(--t2)]">Profile completeness</p>

          <div className="mt-4 flex flex-wrap items-end gap-x-3 gap-y-1">
            <span className="text-[32px] font-semibold tabular-nums leading-none tracking-tight text-[color:var(--t1)] sm:text-[34px]">
              {overall}%
            </span>
            <span className="pb-0.5 text-[13px] tabular-nums text-[color:var(--t2)]">of {TARGET_PCT}% recommended</span>
          </div>

          <div className="mt-3">
            <div className="relative h-2.5 overflow-hidden rounded-full bg-[color:var(--s4)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--line2)_70%,transparent)]">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-300 ease-out"
                style={{ width: `${Math.min(100, overall)}%` }}
              />
              <div
                className="pointer-events-none absolute top-1/2 h-3 w-px -translate-y-1/2 bg-[color:var(--t1)]/25"
                style={{ left: `${TARGET_PCT}%` }}
                aria-hidden
              />
            </div>
          </div>

          {overall < TARGET_PCT && ptsToGoal > 0 ? (
            <p className="mt-3 max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
              {ptsToGoal} points to goal — fill the areas below so AI drafts stay on-brand.
            </p>
          ) : overall >= TARGET_PCT ? (
            <p className="mt-3 max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
              You are in a strong range for AI-assisted content.
            </p>
          ) : null}
        </div>

        <div className="h-px w-full shrink-0 bg-[color:var(--line)]" aria-hidden />

        {/* Pillar coverage */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t2)]">Coverage by area</p>
            {showNotice ? (
              <span className="rounded-full bg-[color:var(--s4)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[color:var(--t1)]">
                {zeroCount} to strengthen
              </span>
            ) : null}
          </div>

          <div className={cn('mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4', compact ? 'sm:gap-2' : 'sm:gap-3')}>
            {PILLARS.map(({ key, label }) => {
              const v = Math.round((hs[key] as number) ?? 0);
              const empty = v === 0;
              return (
                <div
                  key={key}
                  className={cn(
                    'flex min-h-[4.5rem] flex-col justify-between rounded-xl border px-3 py-2.5 transition-colors',
                    'border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--s3)_42%,var(--s2)_58%)]',
                    empty && 'border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--s3)_28%,var(--s2)_72%)]',
                  )}
                >
                  <span className="text-[11px] font-medium leading-tight text-[color:var(--t2)]">{label}</span>
                  <span
                    className={cn(
                      'mt-2 text-[15px] font-semibold tabular-nums tracking-tight',
                      empty ? 'text-[color:var(--t2)]' : 'text-[color:var(--t1)]',
                    )}
                  >
                    {v}
                  </span>
                </div>
              );
            })}
          </div>

          {showNotice ? (
            <p className="mt-4 max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
              Add context in Company DNA when you can — most teams finish in a few minutes.
            </p>
          ) : null}
        </div>

        <div className="mt-auto flex flex-col gap-3 pt-1">
          <button
            type="button"
            onClick={onViewProfile}
            className={cn(
              'flex w-full items-center justify-center gap-2 rounded-xl border-0 px-4 py-3 text-[13px] font-semibold',
              'bg-[color:var(--color-primary-hover)] text-[color:var(--color-primary-text,var(--t1))]',
              'shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-[background-color,transform,opacity] duration-150 ease-out',
              'hover:bg-[color:var(--color-primary)] active:scale-[0.99] active:opacity-95',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
            )}
          >
            Open Company DNA
            <ArrowRight className="size-4 shrink-0 opacity-95" strokeWidth={2} aria-hidden />
          </button>
          <Link
            href="/library/create"
            className="py-1 text-center text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)]"
          >
            Create a module
          </Link>
        </div>
      </div>
    </section>
  );
}
