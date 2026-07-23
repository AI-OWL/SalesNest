'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle2, Dna, Sparkles, Target } from 'lucide-react';
import { workspaceCopy } from '@/lib/branding/workspaceCopy';
import {
  companyDnaPillarHref,
  DNA_READY_OVERALL_PCT,
  type CompanyDnaReadinessStatus,
} from '@/lib/companyDna/dnaGuidance';
import { cn } from '@/lib/utils';
import type { HealthScores } from '@/types/companyDna';

type PillarScoreKey = 'product' | 'objections' | 'competitors' | 'icp';

const PILLARS: {
  key: PillarScoreKey;
  label: string;
  hint: string;
  accent: string;
  rail: string;
  text: string;
}[] = [
  {
    key: 'product',
    label: 'Product',
    hint: 'Offer, proof, positioning',
    accent: 'bg-[color:var(--blue)]',
    rail: 'bg-[color:var(--bt)]',
    text: 'text-[color:var(--blue)]',
  },
  {
    key: 'objections',
    label: 'Objections',
    hint: 'Pushback and replies',
    accent: 'bg-[color:var(--a)]',
    rail: 'bg-[color:var(--at)]',
    text: 'text-[color:var(--a)]',
  },
  {
    key: 'competitors',
    label: 'Competitors',
    hint: 'Alternatives and traps',
    accent: 'bg-[color:var(--pu)]',
    rail: 'bg-[color:var(--put)]',
    text: 'text-[color:var(--pu)]',
  },
  {
    key: 'icp',
    label: 'Buyers',
    hint: 'Roles, pains, triggers',
    accent: 'bg-[color:var(--g)]',
    rail: 'bg-[color:var(--gt)]',
    text: 'text-[color:var(--g)]',
  },
];

function completionTone(readiness: Pick<CompanyDnaReadinessStatus, 'badgeLabel' | 'badgeTone' | 'overallPct' | 'isProfileReady'>) {
  if (readiness.badgeTone === 'ready') {
    return {
      label: readiness.badgeLabel,
      icon: CheckCircle2,
      text: 'text-[color:var(--g)]',
      bg: 'bg-[color:var(--gt)]',
      border: 'border-[color:var(--gb)]',
      message: workspaceCopy.companyDna.readyMessage,
    };
  }
  if (readiness.badgeTone === 'building') {
    return {
      label: readiness.badgeLabel,
      icon: null,
      text: 'text-[color:var(--blue)]',
      bg: 'bg-[color:var(--bt)]',
      border: 'border-[color:var(--bb)]',
      message: 'Add a few more details so generated training sounds like your company.',
    };
  }
  return {
    label: readiness.badgeLabel,
    icon: Target,
    text: 'text-[color:var(--a)]',
    bg: 'bg-[color:var(--at)]',
    border: 'border-[color:var(--ab)]',
    message: 'Add the missing context first. Product, buyers, and objections create the strongest lift.',
  };
}

export type CompanyDnaWalletCardProps = {
  companyName: string;
  healthScores: HealthScores;
  /** From {@link resolveCompanyDnaWorkspaceDisplayStatus} — keeps badge and % aligned across banner and cards. */
  readiness: CompanyDnaReadinessStatus;
  onViewProfile: () => void;
  className?: string;
  /** Tighter spacing for the workspace column. */
  compact?: boolean;
};

export function CompanyDnaWalletCard({
  companyName,
  healthScores: hs,
  readiness,
  onViewProfile,
  className,
  compact = false,
}: CompanyDnaWalletCardProps) {
  const overall = readiness.overallPct;
  const ptsToGoal = Math.max(0, DNA_READY_OVERALL_PCT - overall);
  const zeroCount = PILLARS.filter(({ key }) => ((hs[key] as number) ?? 0) === 0).length;
  const showNotice = zeroCount > 0;
  const tone = completionTone(readiness);
  const ToneIcon = tone.icon;

  return (
    <section
      className={cn(
        'relative flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]',
        'h-full min-h-0 shadow-none',
        className,
      )}
      aria-label="Company DNA summary"
    >
      <header
        className={cn(
          'relative flex shrink-0 items-center justify-between border-b border-[color:var(--line)] px-5',
          compact ? 'py-3' : 'py-3.5',
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]">
            <Dna className="size-3.5" aria-hidden />
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]">
            Company DNA
          </span>
        </div>
        <button
          type="button"
          onClick={onViewProfile}
          className="rounded-full px-2.5 py-1 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
        >
          View full profile
        </button>
      </header>

      <div className={cn('relative flex min-h-0 flex-1 flex-col px-5', compact ? 'gap-5 pb-4 pt-4' : 'gap-6 pb-5 pt-5')}>
        <div>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-[20px] font-semibold leading-tight tracking-[-0.03em] text-[color:var(--t1)] sm:text-[22px]">
                {companyName || 'Your workspace'}
              </h2>
              <p className="mt-1.5 text-[13px] leading-snug text-[color:var(--t2)]">
                {workspaceCopy.companyDna.subtitle}
              </p>
            </div>
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                tone.bg,
                tone.border,
                tone.text,
              )}
            >
              {ToneIcon ? <ToneIcon className="size-3.5" aria-hidden /> : null}
              {tone.label}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-x-3 gap-y-1">
            <span className="text-[42px] font-semibold tabular-nums leading-none tracking-[-0.05em] text-[color:var(--t1)] sm:text-[48px]">
              {overall}%
            </span>
            <span className="pb-1.5 text-[13px] tabular-nums text-[color:var(--t2)]">
              profile completeness · {DNA_READY_OVERALL_PCT}% recommended
            </span>
          </div>

          <div className="mt-3">
            <div className="relative h-3 overflow-hidden rounded-full bg-[color:var(--s4)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--line2)_70%,transparent)]">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-300 ease-out"
                style={{ width: `${Math.min(100, overall)}%` }}
              />
              <div
                className="pointer-events-none absolute top-1/2 h-5 w-px -translate-y-1/2 bg-[color:var(--t1)]/35"
                style={{ left: `${DNA_READY_OVERALL_PCT}%` }}
                aria-hidden
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] font-medium tabular-nums text-[color:var(--t3)]">
              <span>Started</span>
              <span>{DNA_READY_OVERALL_PCT}% target</span>
            </div>
          </div>

          {!readiness.isProfileReady && ptsToGoal > 0 ? (
            <div className="mt-4 rounded-xl border border-[color:var(--ab)] bg-[color:var(--at)] px-3.5 py-3">
              <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                <span className="font-semibold text-[color:var(--a)]">{ptsToGoal} points to goal.</span> {tone.message}
              </p>
            </div>
          ) : readiness.isProfileReady ? (
            <div className="mt-4 rounded-xl border border-[color:var(--gb)] bg-[color:var(--gt)] px-3.5 py-3">
              <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{tone.message}</p>
            </div>
          ) : null}
        </div>

        <div className="h-px w-full shrink-0 bg-[color:var(--line)]" aria-hidden />

        {/* Pillar coverage */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t2)]">Coverage by area</p>
            {showNotice ? (
              <span className="rounded-full border border-[color:var(--ab)] bg-[color:var(--at)] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[color:var(--a)]">
                {zeroCount} to strengthen
              </span>
            ) : null}
          </div>

          <div className={cn('mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4', compact ? 'sm:gap-2' : 'sm:gap-3')}>
            {PILLARS.map(({ key, label, hint, accent, rail, text }) => {
              const v = Math.round((hs[key] as number) ?? 0);
              const empty = v === 0;
              const href = companyDnaPillarHref(key);
              return (
                <Link
                  key={key}
                  href={href}
                  aria-label={`Improve ${label} in Company DNA — ${v} out of 100`}
                  className={cn(
                    'flex min-h-[5.75rem] flex-col justify-between rounded-xl border px-3 py-3 transition-colors',
                    'hover:border-[color:var(--blue)]/35 hover:bg-[color:color-mix(in_oklab,var(--s3)_55%,var(--s2)_45%)]',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                    empty
                      ? 'border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--s3)_26%,var(--s2)_74%)]'
                      : 'border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--s3)_44%,var(--s2)_56%)]',
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cn('size-2 rounded-full', empty ? 'bg-[color:var(--t3)]/40' : accent)} aria-hidden />
                      <span className="truncate text-[12px] font-semibold leading-tight text-[color:var(--t1)]">{label}</span>
                    </div>
                    <p className="mt-1 truncate text-[10px] text-[color:var(--t3)]">{hint}</p>
                  </div>
                  <div className="mt-3">
                    <div className="flex items-end justify-between gap-2">
                      <span
                        className={cn(
                          'text-[18px] font-semibold tabular-nums tracking-tight',
                          empty ? 'text-[color:var(--t2)]' : text,
                        )}
                      >
                        {v}
                      </span>
                      <span className="pb-0.5 text-[10px] font-medium text-[color:var(--t3)]">/100</span>
                    </div>
                    <div className={cn('mt-2 h-1.5 overflow-hidden rounded-full', empty ? 'bg-[color:var(--s4)]' : rail)}>
                      <div
                        className={cn('h-full rounded-full transition-[width] duration-300 ease-out', empty ? 'bg-[color:var(--t3)]/30' : accent)}
                        style={{ width: `${Math.max(4, Math.min(100, v))}%` }}
                      />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {showNotice ? (
            <div className="mt-4 flex gap-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] px-3.5 py-3">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
              <p className="max-w-[58ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
                Start with the empty areas. Most teams can add enough context in a few minutes to improve module quality.
              </p>
            </div>
          ) : null}
        </div>

        <div className="mt-auto flex flex-col gap-3 pt-1">
          <button
            type="button"
            onClick={onViewProfile}
            className={cn(
              'flex w-full items-center justify-center gap-2 rounded-xl border-0 px-4 py-3.5 text-[13px] font-semibold',
              'bg-[color:var(--color-primary-hover)] text-[color:var(--color-primary-text,var(--t1))]',
              'shadow-none transition-[background-color,transform,opacity] duration-150 ease-out',
              'hover:bg-[color:var(--color-primary)] active:scale-[0.99] active:opacity-95',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
            )}
          >
            {workspaceCopy.companyDna.openProfile}
            <ArrowRight className="size-4 shrink-0 opacity-95" strokeWidth={2} aria-hidden />
          </button>
          <Link
            href="/library/create"
            className="rounded-lg py-1.5 text-center text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
          >
            {workspaceCopy.companyDna.createCourse}
          </Link>
        </div>
      </div>
    </section>
  );
}
