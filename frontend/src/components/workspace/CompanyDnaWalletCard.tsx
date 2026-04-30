'use client';

import Link from 'next/link';
import { ArrowRight, ChevronRight } from 'lucide-react';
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
        'flex min-h-0 flex-col overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s2)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]',
        'h-full min-h-0',
        className,
      )}
      aria-label="Company DNA summary"
    >
      <div
        className={cn(
          'flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line)] px-[18px]',
          compact ? 'pb-2.5 pt-3' : 'pb-3 pt-3.5',
        )}
      >
        <span className={'text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]'}>
          Company DNA
        </span>
        <button
          type="button"
          onClick={onViewProfile}
          className={
            'inline-flex shrink-0 items-center gap-0.5 border-0 bg-transparent p-0 text-[11px] font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--blue)]'
          }
        >
          Details
          <ChevronRight className="size-3.5 opacity-60" aria-hidden />
        </button>
      </div>

      <div
        className={cn(
          'flex flex-col px-[18px]',
          compact ? 'gap-0 pb-4 pt-4' : 'gap-0 pb-5 pt-5',
        )}
      >
        {/* Score cluster — one inset panel so it reads as a single unit */}
        <div
          className={
            'rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/35 px-3.5 py-3.5 sm:px-4 sm:py-4'
          }
        >
          <p className={'truncate text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]'}>
            {companyName || 'Your workspace'}
          </p>
          <p className={'mt-0.5 text-[12px] text-[color:var(--t3)]'}>Profile completeness</p>

          <div className={'mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1'}>
            <span className={'text-[28px] font-semibold tabular-nums tracking-tight text-[color:var(--t1)] sm:text-[30px]'}>
              {`${overall}%`}
            </span>
            <span className={'text-[12px] tabular-nums text-[color:var(--t3)]'}>of {TARGET_PCT}% recommended</span>
          </div>

          <div className={'mt-2.5'}>
            <div className={'relative h-2 overflow-hidden rounded-full bg-[color:var(--s4)]'}>
              <div
                className={'absolute left-0 top-0 h-full rounded-full bg-[color:var(--t2)] transition-all'}
                style={{ width: `${Math.min(100, overall)}%` }}
              />
              <div
                className={
                  'absolute top-1/2 h-3 w-px -translate-y-1/2 bg-[color:var(--t1)]/20'
                }
                style={{ left: `${TARGET_PCT}%` }}
                aria-hidden
              />
            </div>
          </div>

          {overall < TARGET_PCT && ptsToGoal > 0 ? (
            <p className={'mt-2 text-[12px] leading-snug text-[color:var(--t3)]'}>
              {`${ptsToGoal} points to go — completing the areas below keeps training on-brand.`}
            </p>
          ) : overall >= TARGET_PCT ? (
            <p className={'mt-2 text-[12px] leading-snug text-[color:var(--t3)]'}>You are in a good range for AI drafts.</p>
          ) : null}
        </div>

        {/* Areas — same weight for all; empty = dashed outline only (no per-tile colour) */}
        <div className={cn('border-b border-[color:var(--line)]', compact ? 'mt-4 pb-4' : 'mt-5 pb-5')}>
          <div className={'flex items-baseline justify-between gap-2'}>
            <p className={'text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]'}>Areas</p>
            {showNotice ? (
              <p className={'text-[11px] text-[color:var(--t3)]'}>
                <span className={'font-medium text-[color:var(--t2)]'}>{zeroCount} to add</span>
              </p>
            ) : null}
          </div>
          <div className={'mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4'}>
            {PILLARS.map(({ key, label }) => {
              const v = Math.round((hs[key] as number) ?? 0);
              const empty = v === 0;
              return (
                <div
                  key={key}
                  className={cn(
                    'flex flex-col rounded-lg px-2.5 py-2',
                    'border border-[color:var(--line)] bg-[color:var(--s2)]',
                    empty && 'border-dashed border-[color:var(--line2)] bg-[color:var(--s3)]/25',
                  )}
                >
                  <span className={'text-[11px] text-[color:var(--t3)]'}>{label}</span>
                  <span className={'mt-0.5 text-[13px] font-semibold tabular-nums text-[color:var(--t1)]'}>{v}</span>
                </div>
              );
            })}
          </div>
          {showNotice ? (
            <p className={'mt-3 text-[12px] leading-snug text-[color:var(--t3)]'}>
              Open Company DNA when you are ready — it only takes a few minutes.
            </p>
          ) : null}
        </div>

        {/* Actions sit directly under content — no flex spacer */}
        <div className={cn('flex flex-col gap-2', compact ? 'pt-4' : 'pt-5')}>
          <button
            type="button"
            onClick={onViewProfile}
            className={
              'flex w-full items-center justify-center gap-2 rounded-[10px] border-0 bg-[color:var(--blue)] px-3 py-2.5 text-[13px] font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--blue)] active:opacity-90'
            }
          >
            Open Company DNA
            <ArrowRight className={'size-3.5 shrink-0 opacity-90'} aria-hidden />
          </button>
          <Link
            href="/library/create"
            className={
              'py-1 text-center text-[12px] font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)]'
            }
          >
            Create a module
          </Link>
        </div>
      </div>
    </section>
  );
}
