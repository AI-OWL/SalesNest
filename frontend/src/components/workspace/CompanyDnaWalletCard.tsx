'use client';

import {
  DollarSign,
  MessageCircleWarning,
  Package,
  Target,
  Users,
} from 'lucide-react';

import {
  OnboardingChecklistCard,
  type OnboardingChecklistStep,
} from '@/components/ui/onboarding-1';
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

const PILLARS: {
  key: WorkspaceDnaPillarKey;
  title: string;
  action: string;
  doneHint: string;
  icon: OnboardingChecklistStep['icon'];
  iconClassName: string;
}[] = [
  {
    key: 'product',
    title: 'Product',
    action: 'Describe what you sell',
    doneHint: 'What you sell is documented',
    icon: (p) => <Package aria-hidden {...p} />,
    iconClassName: 'bg-sky-500/15 text-sky-700 dark:text-sky-400',
  },
  {
    key: 'icp',
    title: 'Buyers',
    action: 'Describe who you sell to',
    doneHint: 'Ideal buyers are documented',
    icon: (p) => <Users aria-hidden {...p} />,
    iconClassName: 'bg-violet-500/15 text-violet-700 dark:text-violet-400',
  },
  {
    key: 'objections',
    title: 'Objections',
    action: 'Add common objections',
    doneHint: 'Common objections are covered',
    icon: (p) => <MessageCircleWarning aria-hidden {...p} />,
    iconClassName: 'bg-amber-500/15 text-amber-800 dark:text-amber-400',
  },
  {
    key: 'competitors',
    title: 'Competitors',
    action: 'Add your competitors',
    doneHint: 'Competitive landscape is captured',
    icon: (p) => <Target aria-hidden {...p} />,
    iconClassName: 'bg-rose-500/15 text-rose-700 dark:text-rose-400',
  },
  {
    key: 'pricing',
    title: 'Pricing',
    action: 'Add your pricing',
    doneHint: 'Pricing context is in place',
    icon: (p) => <DollarSign aria-hidden {...p} />,
    iconClassName: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  },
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

export function CompanyDnaWalletCard({
  companyName,
  healthScores: hs,
  readiness,
  onOpenDetails,
  className,
}: CompanyDnaWalletCardProps) {
  const overall = readiness.overallPct;
  const toGoal = Math.max(0, DNA_READY_OVERALL_PCT - overall);

  const nextStep = PILLARS.map((p) => ({
    ...p,
    score: areaScore(hs, p.key),
    gain: (100 - areaScore(hs, p.key)) * DNA_PILLAR_WEIGHT_PCT[p.key],
  }))
    .filter((p) => p.gain > 0)
    .sort((a, b) => b.gain - a.gain)[0];

  const steps: OnboardingChecklistStep[] = PILLARS.map((pillar) => {
    const score = areaScore(hs, pillar.key);
    const done = score >= AREA_DONE_PCT;
    return {
      id: pillar.key,
      title: pillar.title,
      description: done
        ? `${pillar.doneHint} · ${score}%`
        : score > 0
          ? `${pillar.action} · ${score}% so far`
          : pillar.action,
      done,
      icon: pillar.icon,
      iconClassName: pillar.iconClassName,
      trailing: done ? 'checkbox' : 'arrow',
      onSelect: () => onOpenDetails(pillar.key),
    };
  });

  const areasDone = steps.filter((s) => s.done).length;
  const allAreasDone = areasDone === steps.length;

  const description = readiness.isProfileReady
    ? 'Profile complete. Training will sound like your business.'
    : nextStep
      ? `Profile is ${overall}% ready. Next: ${nextStep.action.toLowerCase()}.`
      : toGoal > 0
        ? `Profile is ${overall}% complete — ${toGoal} more points to reach ${DNA_READY_OVERALL_PCT}.`
        : 'Add more company context so training sounds like you.';

  const ctaLabel = readiness.isProfileReady
    ? 'View detailed report'
    : allAreasDone
      ? 'Finish company profile'
      : 'Continue setup';

  return (
    <OnboardingChecklistCard
      className={cn('min-h-0 flex-1', className)}
      title={titleCaseCompanyName(companyName?.trim() || '') || 'Company Information'}
      description={description}
      progressLabel="Company Information"
      headerAction={<DnaStatusBadge readiness={readiness} />}
      steps={steps}
      ctaLabel={ctaLabel}
      onCta={() => {
        if (readiness.isProfileReady || allAreasDone) {
          onOpenDetails();
          return;
        }
        if (nextStep) {
          onOpenDetails(nextStep.key);
          return;
        }
        onOpenDetails();
      }}
    />
  );
}
