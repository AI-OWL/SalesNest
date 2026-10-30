'use client';

import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  DollarSign,
  MessageCircleWarning,
  Package,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react';

import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { DnaStatusBadge } from '@/components/workspace/CompanyDnaDetailSheet';
import {
  DNA_PILLAR_WEIGHT_PCT,
  DNA_READY_OVERALL_PCT,
  type CompanyDnaReadinessStatus,
  type WorkspaceDnaPillarKey,
} from '@/lib/companyDna/dnaGuidance';
import { titleCaseCompanyName } from '@/lib/orgNewHireCourseTitle';
import { cn } from '@/lib/utils';
import type { HealthScores } from '@/types/companyDna';

/** Area is “done” when it reaches the strong threshold used across DNA UI. */
const AREA_DONE_PCT = 80;

export const COMPANY_DNA_CARD_CHROME = cn(
  'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_1px_2px_rgba(15,23,42,0.06),0_0_0_1px_rgba(15,23,42,0.04)]',
  'dark:border-[color:rgba(255,255,255,0.12)] dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.28)]',
);

export const COMPANY_DNA_CARD_LINK =
  'inline-flex w-fit items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-1.5 text-sn-sm font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--s2)] disabled:opacity-60';

const PILLARS: {
  key: WorkspaceDnaPillarKey;
  title: string;
  action: string;
  doneHint: string;
  icon: LucideIcon;
  iconShell: string;
}[] = [
  { key: 'product', title: 'Product', action: 'Describe what you sell', doneHint: 'What you sell is documented', icon: Package, iconShell: WORKSPACE_KPI_ICON_SHELL.sky },
  { key: 'icp', title: 'Buyers', action: 'Describe who you sell to', doneHint: 'Ideal buyers are documented', icon: Users, iconShell: WORKSPACE_KPI_ICON_SHELL.violet },
  { key: 'objections', title: 'Objections', action: 'Add common objections', doneHint: 'Common objections are covered', icon: MessageCircleWarning, iconShell: WORKSPACE_KPI_ICON_SHELL.amber },
  { key: 'competitors', title: 'Competitors', action: 'Add your competitors', doneHint: 'Competitive landscape is captured', icon: Target, iconShell: WORKSPACE_KPI_ICON_SHELL.orange },
  { key: 'pricing', title: 'Pricing', action: 'Add your pricing', doneHint: 'Pricing context is in place', icon: DollarSign, iconShell: WORKSPACE_KPI_ICON_SHELL.emerald },
];

function areaScore(hs: HealthScores, key: WorkspaceDnaPillarKey): number {
  return Math.min(100, Math.max(0, Math.round(Number(hs[key]) || 0)));
}

export type CompanyDnaWalletCardProps = {
  companyName: string;
  healthScores: HealthScores;
  /** From {@link resolveCompanyDnaWorkspaceDisplayStatus} — keeps badge and % aligned across banner and cards. */
  readiness: CompanyDnaReadinessStatus;
  /**
   * Opens the detailed report side panel.
   * Pass a pillar key to focus that area’s breakdown (incomplete rows).
   */
  onOpenDetails: (pillar?: WorkspaceDnaPillarKey) => void;
  className?: string;
};

/** Ring color follows the same band as {@link DnaStatusBadge} so the two never disagree. */
const RING_TONE: Record<CompanyDnaReadinessStatus['badgeTone'], string> = {
  ready: 'var(--g)',
  building: 'var(--blue)',
  needs_context: 'var(--a)',
};

function ProfileStrengthRing({ overall, tone }: { overall: number; tone: CompanyDnaReadinessStatus['badgeTone'] }) {
  const size = 56;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const color = RING_TONE[tone];
  return (
    <div className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg className="-rotate-90" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - overall / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
        />
      </svg>
      <span className="absolute text-[13px] font-bold tabular-nums tracking-tight" style={{ color }}>
        {overall}%
      </span>
    </div>
  );
}

export function CompanyDnaWalletCard({
  companyName,
  healthScores: hs,
  readiness,
  onOpenDetails,
  className,
}: CompanyDnaWalletCardProps) {
  const reduceMotion = useReducedMotion();
  const overall = readiness.overallPct;
  const toGoal = Math.max(0, DNA_READY_OVERALL_PCT - overall);

  // Least-complete first so the areas that still need work lead the grid.
  const pillars = PILLARS.map((p) => {
    const score = areaScore(hs, p.key);
    return {
      ...p,
      score,
      done: score >= AREA_DONE_PCT,
      gain: (100 - score) * DNA_PILLAR_WEIGHT_PCT[p.key],
    };
  }).sort((a, b) => a.score - b.score);

  const nextStep = pillars.filter((p) => p.gain > 0).sort((a, b) => b.gain - a.gain)[0];
  const areasDone = pillars.filter((p) => p.done).length;
  const allAreasDone = areasDone === pillars.length;

  const description = readiness.isProfileReady
    ? 'Profile complete. Training will sound like your business.'
    : nextStep
      ? `Next: ${nextStep.action.toLowerCase()}.`
      : toGoal > 0
        ? `${toGoal} more points to reach ${DNA_READY_OVERALL_PCT}%.`
        : 'Add more company context so training sounds like you.';

  const ctaLabel = readiness.isProfileReady
    ? 'View detailed report'
    : allAreasDone
      ? 'Finish company profile'
      : 'Continue setup';

  const title = titleCaseCompanyName(companyName?.trim() || '');

  return (
    <section
      aria-label="Company Information"
      className={cn('flex h-full w-full flex-col p-6', COMPANY_DNA_CARD_CHROME, className)}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]">
            <Building2 className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Company Information
            </p>
            <h3 className="truncate text-base font-semibold tracking-tight text-[color:var(--t1)]">
              {title || 'Your company profile'}
            </h3>
          </div>
        </div>
        <ProfileStrengthRing overall={overall} tone={readiness.badgeTone} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <DnaStatusBadge readiness={readiness} />
        <span className="text-sn-sm text-[color:var(--t2)]">
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">{areasDone}</span> of{' '}
          {pillars.length} areas complete · {description}
        </span>
      </div>

      <ul className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-2.5">
        {pillars.map((pillar, idx) => {
          const Icon = pillar.icon;
          return (
            <motion.li
              key={pillar.key}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1], delay: reduceMotion ? 0 : idx * 0.04 }}
            >
              <button
                type="button"
                onClick={() => onOpenDetails(pillar.key)}
                aria-label={`${pillar.title}: ${pillar.score}% — open details`}
                className="group flex h-full w-full flex-col rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-3 text-left transition-[background-color,border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-[color:color-mix(in_oklab,var(--blue)_55%,var(--line2))] hover:bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))] hover:shadow-[0_8px_20px_-6px_rgba(15,23,42,0.18)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--blue)_40%,transparent)] active:translate-y-0 motion-reduce:hover:translate-y-0 dark:bg-transparent dark:hover:bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] dark:hover:shadow-[0_8px_24px_-6px_rgba(0,0,0,0.5)]"
              >
                <span className="flex items-center gap-2">
                  <span
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset transition-transform duration-200 group-hover:scale-110 motion-reduce:group-hover:scale-100',
                      pillar.iconShell,
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)] group-hover:text-[color:var(--t2)]">
                    {pillar.title}
                  </span>
                  <ArrowRight
                    className="size-3.5 shrink-0 -translate-x-1 text-[color:var(--blue)] opacity-0 transition-[opacity,transform] duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
                    aria-hidden
                  />
                </span>
                <span className="mt-2.5 text-[1.5rem] font-semibold leading-none tabular-nums tracking-tight text-[color:var(--t1)]">
                  {pillar.score}%
                </span>
                <span className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[color:var(--line2)]" aria-hidden>
                  <span
                    className="block h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
                    style={{
                      width: `${pillar.score}%`,
                      background: pillar.done ? 'var(--g)' : 'var(--blue)',
                    }}
                  />
                </span>
                <span className="mt-2 line-clamp-1 text-[11px] leading-snug text-[color:var(--t3)] group-hover:text-[color:var(--t2)]">
                  {pillar.done ? pillar.doneHint : pillar.action}
                </span>
              </button>
            </motion.li>
          );
        })}
      </ul>

      <div className="mt-auto pt-5">
        <button
          type="button"
          className={COMPANY_DNA_CARD_LINK}
          onClick={() => onOpenDetails(readiness.isProfileReady || allAreasDone ? undefined : nextStep?.key)}
        >
          {ctaLabel}
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </section>
  );
}
