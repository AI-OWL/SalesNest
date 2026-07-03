'use client';

import { AlertCircle, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbCardShell } from '@/app/onboarding/onboardingBlockTheme';
import {
  buildOnboardingDnaGapHints,
  type OnboardingDnaGapHint,
} from '@/features/onboarding/buildOnboardingDnaGapHints';
import type { RagGapReport } from '@/features/onboarding/rag/onboardingRagApi';
import { DNA_REVIEW_COMPLETENESS_THRESHOLD } from '@/features/onboarding/teamDnaReviewFields';

type Props = {
  dnaPct: number;
  gapReport?: RagGapReport | null;
  analyzing?: boolean;
  className?: string;
};

function DnaRing({ pct, analyzing }: { pct: number; analyzing?: boolean }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const ready = clamped >= DNA_REVIEW_COMPLETENESS_THRESHOLD;
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex h-[5.5rem] w-[5.5rem] shrink-0 items-center justify-center">
      <svg className="-rotate-90" width="88" height="88" viewBox="0 0 88 88" aria-hidden>
        <circle cx="44" cy="44" r={radius} fill="none" stroke="currentColor" strokeWidth="6" className="text-[color:var(--line2)]" />
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn(
            'transition-[stroke-dashoffset] duration-500',
            ready ? 'text-emerald-500' : 'text-[color:var(--onb-blue)]',
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[22px] font-semibold tabular-nums leading-none text-[color:var(--t1)]">
          {analyzing ? '…' : `${clamped}%`}
        </span>
        <span className="mt-0.5 text-[10px] uppercase tracking-wide text-[color:var(--t2)]">DNA</span>
      </div>
    </div>
  );
}

function HintRow({ hint }: { hint: OnboardingDnaGapHint }) {
  return (
    <li className="flex items-start gap-2 text-[12.5px] leading-relaxed text-[color:var(--t2)]">
      <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[color:var(--onb-blue)]" aria-hidden />
      <span>
        {hint.label}
        {hint.impactPct > 0 ? (
          <span className="ml-1 text-[11px] text-[color:var(--t3)]">(+ up to {hint.impactPct}%)</span>
        ) : null}
      </span>
    </li>
  );
}

export function OnboardingDnaProgressPanel({ dnaPct, gapReport, analyzing, className }: Props) {
  const ready = dnaPct >= DNA_REVIEW_COMPLETENESS_THRESHOLD;
  const hints = buildOnboardingDnaGapHints(gapReport, dnaPct);

  return (
    <div className={cn(onbCardShell, 'rounded-xl border p-4 sm:p-5', className)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <DnaRing pct={dnaPct} analyzing={analyzing} />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[14px] font-medium text-[color:var(--t1)]">Company DNA completeness</p>
            {ready ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600">
                <CheckCircle2 className="h-3 w-3" aria-hidden />
                Ready — {DNA_REVIEW_COMPLETENESS_THRESHOLD}%+ reached
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-500">
                <AlertCircle className="h-3 w-3" aria-hidden />
                {DNA_REVIEW_COMPLETENESS_THRESHOLD}% required to enter
              </span>
            )}
          </div>
          <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
            {analyzing
              ? 'Analyzing your documents with our RAG pipeline — extracting product, ICP, objections, and process details…'
              : ready
                ? 'Your profile meets the minimum threshold. Review the populated template, accept the legal terms, then confirm to open your workspace.'
                : 'Add the missing information below by uploading documents or entering text. Each area increases your DNA score.'}
          </p>
        </div>
      </div>

      {!ready && hints.length > 0 ? (
        <div className="mt-4 border-t border-[color:var(--line)] pt-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
            What&apos;s missing
          </p>
          <ul className="space-y-1.5">
            {hints.map((hint, i) => (
              <HintRow key={`${hint.label}-${i}`} hint={hint} />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
