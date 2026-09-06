import type { Dealership, OwnerManager, StoreRow } from '@/features/owner-portfolio/api';

/** Catalog health buckets — filters + category sections. */
export type PriorityBand = 'critical' | 'watch' | 'healthy' | 'new';

/** Onboarding progress derived from training telemetry. */
export type OnboardingStage = 'not_started' | 'behind' | 'in_progress' | 'ready';

/** One insight highlight tied to a live metric (shown in Branch insight). */
export type BranchHighlight = {
  /** Short metric label, e.g. "Company DNA 6%" */
  label: string;
  /** Plain-language why it matters (no em dashes). */
  detail: string;
  tone: 'bad' | 'warn' | 'good' | 'info';
};

export type BranchCatalogCard = {
  dealership: Dealership;
  metrics: StoreRow | null;
  priorityScore: number;
  band: PriorityBand;
  onboarding: OnboardingStage;
  reasons: string[];
  /** @deprecated Prefer `highlights`; kept for older call sites. */
  analysis: string[];
  highlights: BranchHighlight[];
  managerName: string | null;
  managerEmail: string | null;
  /** Estimated training / ramp cost avoided vs slow peers (owner-friendly KPI). */
  revenueSavedUsd: number | null;
};

export const BAND_SECTION_ORDER: PriorityBand[] = ['critical', 'watch', 'new', 'healthy'];

export const ONBOARDING_ORDER: OnboardingStage[] = [
  'not_started',
  'behind',
  'in_progress',
  'ready',
];

export function bandLabel(band: PriorityBand): string {
  if (band === 'critical') return 'Needs attention';
  if (band === 'watch') return 'Warning';
  if (band === 'new') return 'Needs setup';
  return 'Performing well';
}

export function bandSectionTitle(band: PriorityBand): string {
  return bandLabel(band);
}

export function bandSectionHint(band: PriorityBand): string {
  if (band === 'critical') return 'High risk. Stalled hires, low completion, or manager backlog.';
  if (band === 'watch') return 'Elevated risk. Keep an eye on ramp and coaching.';
  if (band === 'new') return 'No training telemetry yet. Finish DNA or invite a branch admin.';
  return 'Branches performing well. DNA and modules on track.';
}

export function bandAccentClass(band: PriorityBand): string {
  if (band === 'critical') return 'text-[color:var(--r)]';
  if (band === 'watch') return 'text-[color:var(--a)]';
  if (band === 'new') return 'text-[color:var(--blue)]';
  return 'text-[color:var(--g)]';
}

export function bandDotClass(band: PriorityBand): string {
  if (band === 'critical') return 'bg-[color:var(--r)]';
  if (band === 'watch') return 'bg-[color:var(--a)]';
  if (band === 'new') return 'bg-[color:var(--blue)]';
  return 'bg-[color:var(--g)]';
}

export function onboardingLabel(stage: OnboardingStage): string {
  if (stage === 'not_started') return 'Not started';
  if (stage === 'behind') return 'Behind onboarding';
  if (stage === 'in_progress') return 'Onboarding in progress';
  return 'Ready';
}

export function formatUsd(amount: number | null): string {
  if (amount == null || Number.isNaN(amount)) return 'N/A';
  if (amount >= 1000) {
    const k = Math.round(amount / 100) / 10;
    return `$${k}k`;
  }
  return `$${Math.round(amount)}`;
}

/** Owner-facing estimate: ramp cost avoided when DNA + modules are healthy. */
export function estimateRevenueSaved(metrics: StoreRow | null): number | null {
  if (!metrics) return null;
  const dna = metrics.dna_completion_pct ?? 0;
  const modules = metrics.module_completion_pct ?? 0;
  const hires = Math.max(metrics.active_new_hires ?? 0, 1);
  const readiness = (dna * 0.45 + modules * 0.55) / 100;
  const base = readiness * hires * 2800;
  const leadBoost =
    metrics.lead_to_sale_pct != null ? metrics.lead_to_sale_pct * 120 : 0;
  return Math.round(base + leadBoost);
}

function deriveOnboarding(
  band: PriorityBand,
  metrics: StoreRow | null,
): OnboardingStage {
  if (band === 'new' || !metrics) return 'not_started';
  const pct = metrics.module_completion_pct ?? 0;
  const hires = metrics.active_new_hires ?? 0;
  if (hires === 0 && pct === 0) return 'not_started';
  if (pct >= 70 && band === 'healthy') return 'ready';
  if (band === 'critical' || pct < 40) return 'behind';
  return 'in_progress';
}

const HEALTHY_DNA = 70;
const HEALTHY_MODULES = 70;
const TARGET_DAYS = 14;

/**
 * Build owner-facing highlights from the same numbers shown in Snapshot.
 * Ordered by severity so "why it matters" matches what the owner just saw.
 */
export function buildBranchHighlights(
  metrics: StoreRow | null,
  managerLagLabel?: string,
): BranchHighlight[] {
  if (!metrics) {
    return [
      {
        label: 'No training data yet',
        detail: 'This branch has not started reporting onboarding metrics.',
        tone: 'info',
      },
      {
        label: 'Next step',
        detail: 'Finish Company DNA or invite a branch admin so ramp can begin.',
        tone: 'info',
      },
    ];
  }

  const dna = metrics.dna_completion_pct;
  const modules = Math.round(metrics.module_completion_pct ?? 0);
  const stalled = metrics.high_risk_dropoffs ?? 0;
  const hires = metrics.active_new_hires ?? 0;
  const days = metrics.avg_onboarding_days;
  const issues: BranchHighlight[] = [];
  const wins: BranchHighlight[] = [];

  // DNA is the brand foundation — surface it whenever it is off track.
  if (dna != null && dna < 40) {
    issues.push({
      label: `Company DNA ${Math.round(dna)}%`,
      detail: `Far below the ${HEALTHY_DNA}% healthy bar. New hires are missing brand fundamentals.`,
      tone: 'bad',
    });
  } else if (dna != null && dna < HEALTHY_DNA) {
    issues.push({
      label: `Company DNA ${Math.round(dna)}%`,
      detail: `Trailing the ${HEALTHY_DNA}% healthy bar. Brand readiness needs a push.`,
      tone: 'warn',
    });
  } else if (dna != null && dna >= HEALTHY_DNA) {
    wins.push({
      label: `Company DNA ${Math.round(dna)}%`,
      detail: 'Brand fundamentals are on track for this branch.',
      tone: 'good',
    });
  }

  if (modules < 40) {
    issues.push({
      label: `Modules ${modules}%`,
      detail: `Mandatory training completion is well below the ${HEALTHY_MODULES}% healthy bar.`,
      tone: 'bad',
    });
  } else if (modules < HEALTHY_MODULES) {
    issues.push({
      label: `Modules ${modules}%`,
      detail: `Trailing peers versus the ${HEALTHY_MODULES}% healthy bar. A nudge may help.`,
      tone: 'warn',
    });
  } else {
    wins.push({
      label: `Modules ${modules}%`,
      detail: 'Mandatory module completion is at or above the healthy bar.',
      tone: 'good',
    });
  }

  if (stalled > 0) {
    issues.push({
      label: `${stalled} stalled hire${stalled === 1 ? '' : 's'}`,
      detail:
        hires > 0
          ? `${stalled} of ${hires} active new hire${hires === 1 ? '' : 's'} look stalled with incomplete ramp risk.`
          : 'Stalled new hires raise incomplete ramp risk at this branch.',
      tone: stalled >= 3 || metrics.risk === 'High' ? 'bad' : 'warn',
    });
  } else if (metrics.risk === 'High') {
    issues.push({
      label: 'High drop-off risk',
      detail: 'Retention signals are weak versus healthier branches in your group.',
      tone: 'bad',
    });
  } else if (metrics.risk === 'Medium') {
    issues.push({
      label: 'Elevated risk',
      detail: 'Keep an eye on ramp and coaching so this does not slip further.',
      tone: 'warn',
    });
  }

  if (days != null && days > 21) {
    issues.push({
      label: `${days} days to ready`,
      detail: `Average time to ready is slower than the ${TARGET_DAYS} day target.`,
      tone: 'bad',
    });
  } else if (days != null && days > TARGET_DAYS) {
    issues.push({
      label: `${days} days to ready`,
      detail: `Above the ${TARGET_DAYS} day target. Watch onboarding velocity.`,
      tone: 'warn',
    });
  } else if (days != null && days > 0) {
    wins.push({
      label: `${days} days to ready`,
      detail: `At or near the ${TARGET_DAYS} day target for this branch.`,
      tone: 'good',
    });
  }

  if (managerLagLabel === 'Slow to review') {
    issues.push({
      label: 'Manager reviews lagging',
      detail: 'Pending coaching reviews are aging and delaying new hire ramp.',
      tone: 'bad',
    });
  } else if (managerLagLabel === 'Watch') {
    issues.push({
      label: 'Manager reviews pending',
      detail: 'Some coaching tasks are waiting on the branch manager.',
      tone: 'warn',
    });
  }

  if (hires === 0 && modules === 0 && (dna == null || dna === 0)) {
    return [
      {
        label: 'No active onboarding',
        detail: 'Set up Company DNA or invite a branch admin to begin ramp.',
        tone: 'info',
      },
    ];
  }

  if (issues.length > 0) {
    return issues.slice(0, 5);
  }

  if (wins.length === 0) {
    return [
      {
        label: 'Training on track',
        detail: 'Metrics look healthy relative to your other branches.',
        tone: 'good',
      },
    ];
  }

  return wins.slice(0, 5);
}

/** One recommended owner action based on band + live metrics. */
export function recommendedOwnerAction(card: {
  band: PriorityBand;
  metrics: StoreRow | null;
  managerName: string | null;
}): { title: string; detail: string } {
  const { band, metrics, managerName } = card;
  const manager = managerName?.split(' ')[0] || 'the branch manager';

  if (band === 'new' || !metrics) {
    return {
      title: 'Finish setup',
      detail:
        'Invite a branch admin and complete Company DNA so this location can start reporting ramp.',
    };
  }

  const dna = metrics.dna_completion_pct ?? 0;
  const modules = metrics.module_completion_pct ?? 0;
  const stalled = metrics.high_risk_dropoffs ?? 0;

  if (stalled > 0) {
    return {
      title: 'Unblock stalled hires',
      detail: `Ask ${manager} to review the ${stalled} stalled hire${stalled === 1 ? '' : 's'} and clear pending coaching this week.`,
    };
  }

  if (dna < 40) {
    return {
      title: 'Raise Company DNA',
      detail: `DNA is at ${Math.round(dna)}%. Push brand fundamentals before more hires start modules.`,
    };
  }

  if (modules < 40) {
    return {
      title: 'Drive module completion',
      detail: `Modules are at ${Math.round(modules)}%. Have ${manager} set a weekly completion target for active hires.`,
    };
  }

  if (band === 'critical' || band === 'watch') {
    return {
      title: 'Tighten coaching cadence',
      detail: `Open this branch and review pending coaching with ${manager} so ramp does not slip further.`,
    };
  }

  return {
    title: 'Keep the cadence',
    detail: `This branch is healthy. Spot-check DNA and modules weekly with ${manager}.`,
  };
}

export function scoreBranch(
  d: Dealership,
  metrics: StoreRow | null,
  managerLagLabel?: string,
  manager?: OwnerManager | null,
): BranchCatalogCard {
  const managerName =
    d.contact_name?.trim() || manager?.full_name?.trim() || null;
  const managerEmail =
    d.contact_email?.trim() || manager?.email?.trim() || null;
  const revenueSavedUsd = estimateRevenueSaved(metrics);
  const highlights = buildBranchHighlights(metrics, managerLagLabel);
  const analysis = highlights.map((h) => `${h.label}. ${h.detail}`);

  if (!metrics) {
    return {
      dealership: d,
      metrics: null,
      priorityScore: 40,
      band: 'new',
      onboarding: 'not_started',
      reasons: ['Needs setup'],
      analysis,
      highlights,
      managerName,
      managerEmail,
      revenueSavedUsd: null,
    };
  }

  let score = 0;
  const reasons: string[] = [];
  const dna = metrics.dna_completion_pct;

  if (metrics.risk === 'High') {
    score += 50;
    reasons.push('High drop-off risk');
  } else if (metrics.risk === 'Medium') {
    score += 25;
    reasons.push('Elevated risk');
  }

  if (metrics.high_risk_dropoffs > 0) {
    score += Math.min(30, metrics.high_risk_dropoffs * 8);
    reasons.push(
      `${metrics.high_risk_dropoffs} stalled hire${metrics.high_risk_dropoffs === 1 ? '' : 's'}`,
    );
  }

  if (dna != null && dna < 40) {
    score += 28;
    reasons.push(`${Math.round(dna)}% DNA`);
  } else if (dna != null && dna < HEALTHY_DNA) {
    score += 14;
    reasons.push(`${Math.round(dna)}% DNA`);
  }

  if (metrics.module_completion_pct < 50) {
    score += 25;
    reasons.push(`${Math.round(metrics.module_completion_pct)}% modules done`);
  } else if (metrics.module_completion_pct < HEALTHY_MODULES) {
    score += 12;
    reasons.push(`${Math.round(metrics.module_completion_pct)}% modules done`);
  }

  if (metrics.avg_onboarding_days != null && metrics.avg_onboarding_days > 21) {
    score += 18;
    reasons.push(`${metrics.avg_onboarding_days}d to ready`);
  } else if (metrics.avg_onboarding_days != null && metrics.avg_onboarding_days > TARGET_DAYS) {
    score += 8;
  }

  if (managerLagLabel === 'Slow to review') {
    score += 20;
    reasons.push('Manager lagging');
  } else if (managerLagLabel === 'Watch') {
    score += 8;
    reasons.push('Manager reviews pending');
  }

  if (metrics.active_new_hires === 0 && metrics.module_completion_pct === 0) {
    score = Math.max(score, 35);
    if (!reasons.includes('Needs setup')) reasons.push('Needs setup');
  }

  let band: PriorityBand = 'healthy';
  if (score >= 55) band = 'critical';
  else if (score >= 25) band = 'watch';
  else if (reasons.includes('Needs setup')) band = 'new';

  return {
    dealership: d,
    metrics,
    priorityScore: score,
    band,
    onboarding: deriveOnboarding(band, metrics),
    reasons: reasons.slice(0, 3),
    analysis,
    highlights,
    managerName,
    managerEmail,
    revenueSavedUsd,
  };
}
