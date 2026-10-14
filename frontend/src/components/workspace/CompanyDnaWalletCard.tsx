'use client';

import { ArrowRight, Dna } from 'lucide-react';
import { DnaStatusBadge } from '@/components/workspace/CompanyDnaDetailSheet';
import {
  DNA_PILLAR_WEIGHT_PCT,
  DNA_READY_OVERALL_PCT,
  type CompanyDnaReadinessStatus,
  type WorkspaceDnaPillarKey,
} from '@/lib/companyDna/dnaGuidance';
import { cn } from '@/lib/utils';
import type { HealthScores } from '@/types/companyDna';

const PILLARS: { key: WorkspaceDnaPillarKey; label: string; action: string }[] = [
  { key: 'product', label: 'Product', action: 'Describe what you sell' },
  { key: 'icp', label: 'Buyers', action: 'Describe who you sell to' },
  { key: 'objections', label: 'Objections', action: 'Add common objections' },
  { key: 'competitors', label: 'Competitors', action: 'Add your competitors' },
  { key: 'pricing', label: 'Pricing', action: 'Add your pricing' },
];

const STRONG_AREA_PCT = 80;

function areaScore(hs: HealthScores, key: WorkspaceDnaPillarKey): number {
  return Math.min(100, Math.max(0, Math.round(Number(hs[key]) || 0)));
}

export type CompanyDnaWalletCardProps = {
  companyName: string;
  healthScores: HealthScores;
  /** From {@link resolveCompanyDnaWorkspaceDisplayStatus} — keeps badge and % aligned across banner and cards. */
  readiness: CompanyDnaReadinessStatus;
  /** Opens the detailed report side panel. */
  onOpenDetails: () => void;
  className?: string;
};

export function CompanyDnaWalletCard({
  companyName,
  healthScores: hs,
  readiness,
  onOpenDetails,
  className,
}: CompanyDnaWalletCardProps) {
  const overall = readiness.overallPct;
  const toGoal = Math.max(0, DNA_READY_OVERALL_PCT - overall);
  const nextStep = PILLARS.map((p) => ({ ...p, gain: (100 - areaScore(hs, p.key)) * DNA_PILLAR_WEIGHT_PCT[p.key] }))
    .filter((p) => p.gain > 0)
    .sort((a, b) => b.gain - a.gain)[0];

  return (
    <section
      aria-label="Company Information summary"
      onClick={onOpenDetails}
      className={cn(
        'flex h-full min-h-0 cursor-pointer flex-col rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-6 antialiased transition-colors',
        'hover:border-[color:var(--blue)]/30',
        className,
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-sn-xs font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
          <Dna className="size-3.5" aria-hidden />
          Company Information
        </p>
        <DnaStatusBadge readiness={readiness} />
      </header>

      <div className="mt-6 flex items-center gap-6">
        <ScoreRing value={overall} />
        <div className="min-w-0">
          <h2 className="truncate text-sn-xl font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            {companyName || 'Your workspace'}
          </h2>
          <p className="mt-1.5 text-sn-base leading-relaxed text-[color:var(--t2)]">
            {readiness.isProfileReady
              ? 'Profile complete. Training will sound like you.'
              : toGoal > 0
                ? `Profile is ${overall}% complete. ${toGoal} more points to reach ${DNA_READY_OVERALL_PCT}.`
                : 'Add more sources to finish your profile.'}
          </p>
        </div>
      </div>

      <ul
        className="mt-7 grid grid-cols-5 divide-x divide-[color:var(--line)] rounded-xl border border-[color:var(--line)]"
        aria-label="Areas"
      >
        {PILLARS.map(({ key, label }) => {
          const v = areaScore(hs, key);
          const strong = v >= STRONG_AREA_PCT;
          return (
            <li key={key} title={`${label}: ${v} of 100`} className="min-w-0 px-2 py-4 text-center">
              <p
                className={cn(
                  'text-sn-xl font-semibold tabular-nums',
                  strong ? 'text-[color:var(--t1)]' : v > 0 ? 'text-[color:var(--t2)]' : 'text-[color:var(--t3)]',
                )}
              >
                {v > 0 ? v : '–'}
              </p>
              <p className="mt-1.5 truncate text-sn-xs text-[color:var(--t3)]">{label}</p>
            </li>
          );
        })}
      </ul>

      {nextStep && !readiness.isProfileReady ? (
        <p className="mt-5 text-sn-base text-[color:var(--t2)]">
          <span className="text-[color:var(--t3)]">Next step: </span>
          {nextStep.action}
        </p>
      ) : null}

      <div className="mt-auto pt-6">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenDetails();
          }}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 text-sn-base font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/45"
        >
          View detailed report
          <ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
    </section>
  );
}

function ScoreRing({ value }: { value: number }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const pct = Math.min(100, Math.max(0, value));
  return (
    <div className="relative size-[108px] shrink-0" role="img" aria-label={`${pct} out of 100`}>
      <svg viewBox="0 0 108 108" className="size-full -rotate-90">
        <circle cx="54" cy="54" r={r} fill="none" strokeWidth="6" className="stroke-[color:var(--s4)]" />
        <circle
          cx="54"
          cy="54"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          className="stroke-[color:var(--blue)] transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-sn-2xl font-semibold tabular-nums text-[color:var(--t1)]">{pct}</span>
        <span className="mt-1 text-sn-xs text-[color:var(--t3)]">/ 100</span>
      </span>
    </div>
  );
}
