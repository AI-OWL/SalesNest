import type { CompanyDnaWire, HealthScores } from '@/types/companyDna';

/**
 * Company DNA readiness — single source of truth for workspace UI.
 *
 * Thresholds (keep in sync across wallet badge, resume strip, and deep links):
 * - **Profile ready** (`phase === 'ready'`): `health_scores.overall` ≥ {@link DNA_READY_OVERALL_PCT},
 *   DNA has been built, at least one URL source, and ≥ {@link DNA_MIN_SOURCE_COUNT} total sources.
 * - **Nagging resume strip**: shown only while profile is *not* ready (never alongside the green Ready badge).
 * - **Module suggestion blockers**: surfaced on `/companydna` only; they do not re-open the global strip once profile is ready.
 *
 * Badge labels (wallet card):
 * - **Ready** — profile ready
 * - **Building** — overall 45–79 or sources incomplete with overall ≥ 45
 * - **Needs context** — overall &lt; 45
 */
export const DNA_READY_OVERALL_PCT = 80;

/** Minimum attached sources (URLs, docs, CRM, etc.) required for profile-ready. */
export const DNA_MIN_SOURCE_COUNT = 2;

/** Building tone from this overall % upward (until profile-ready). */
export const DNA_BUILDING_OVERALL_PCT = 45;

export type WorkspaceDnaPillarKey = 'product' | 'objections' | 'competitors' | 'icp';

export type CompanyDnaReadinessPhase =
  | 'needs_bootstrap'
  | 'needs_sources'
  | 'needs_profile'
  | 'ready';

export type CompanyDnaBadgeTone = 'ready' | 'building' | 'needs_context';

export type CompanyDnaReadinessStatus = {
  /** Rounded `health_scores.overall` (0–100). */
  overallPct: number;
  phase: CompanyDnaReadinessPhase;
  /** Wallet / summary badge copy. */
  badgeLabel: 'Ready' | 'Building' | 'Needs context';
  badgeTone: CompanyDnaBadgeTone;
  /** True when phase is `ready` — green Ready badge, no nagging strip. */
  isProfileReady: boolean;
  /** Sticky shell strip with % bar + primary Continue CTA. */
  showNaggingResumeStrip: boolean;
  sourceCount: number;
  urlSourceCount: number;
};

const PILLAR_TO_ONBOARDING_STEP: Record<WorkspaceDnaPillarKey, string> = {
  product: 'what_you_sell',
  objections: 'icp',
  competitors: 'what_you_sell',
  icp: 'icp',
};

export function clampOverallPct(overall: number | null | undefined): number {
  return Math.min(100, Math.max(0, Math.round(Number(overall) || 0)));
}

export function countDnaSourceKinds(files: Record<string, unknown>[]) {
  let urls = 0;
  let total = 0;
  for (const raw of files) {
    total += 1;
    const f = raw as { type?: string; source?: string; url?: string; source_url?: string };
    const type = String(f.type ?? '').toLowerCase();
    const source = String(f.source ?? '').toLowerCase();
    if (type === 'url' || source === 'web' || Boolean(f.url || f.source_url)) urls += 1;
  }
  return { urls, total };
}

/**
 * Derives profile readiness from live workspace DNA wire (server health scores + sources).
 */
export function resolveCompanyDnaReadinessStatus(dna: CompanyDnaWire): CompanyDnaReadinessStatus {
  const overallPct = clampOverallPct(dna.health_scores.overall);
  const src = countDnaSourceKinds(dna.source_files);

  let phase: CompanyDnaReadinessPhase;
  if (!dna.dna_built_at) {
    phase = 'needs_bootstrap';
  } else if (src.urls < 1 || src.total < DNA_MIN_SOURCE_COUNT) {
    phase = 'needs_sources';
  } else if (overallPct < DNA_READY_OVERALL_PCT) {
    phase = 'needs_profile';
  } else {
    phase = 'ready';
  }

  const isProfileReady = phase === 'ready';
  const showNaggingResumeStrip = !isProfileReady;

  let badgeLabel: CompanyDnaReadinessStatus['badgeLabel'];
  let badgeTone: CompanyDnaBadgeTone;
  if (isProfileReady) {
    badgeLabel = 'Ready';
    badgeTone = 'ready';
  } else if (overallPct >= DNA_BUILDING_OVERALL_PCT) {
    badgeLabel = 'Building';
    badgeTone = 'building';
  } else {
    badgeLabel = 'Needs context';
    badgeTone = 'needs_context';
  }

  return {
    overallPct,
    phase,
    badgeLabel,
    badgeTone,
    isProfileReady,
    showNaggingResumeStrip,
    sourceCount: src.total,
    urlSourceCount: src.urls,
  };
}

export function isDnaOverallReady(overall: number | null | undefined): boolean {
  return clampOverallPct(overall) >= DNA_READY_OVERALL_PCT;
}

export function companyDnaPillarHref(pillar: WorkspaceDnaPillarKey): string {
  const step = PILLAR_TO_ONBOARDING_STEP[pillar];
  return `/companydna#company-dna-step-${step}`;
}

export function companyDnaStepHref(stepId: string): string {
  return `/companydna#company-dna-step-${stepId}`;
}

type PillarKey = keyof Omit<HealthScores, 'overall'>;

const STRIP_PILLAR_ORDER: PillarKey[] = ['product', 'icp', 'objections', 'competitors', 'pricing'];

function weakestPillar(hs: HealthScores): { key: PillarKey; score: number } | null {
  let best: { key: PillarKey; score: number } | null = null;
  for (const k of STRIP_PILLAR_ORDER) {
    const s = Math.min(100, Math.max(0, Number(hs[k]) || 0));
    if (!best || s < best.score) best = { key: k, score: s };
  }
  return best;
}

/** @deprecated Prefer {@link resolveCompanyDnaReadinessStatus}. */
export function dnaNeedsResumeStripAttention(dna: CompanyDnaWire): boolean {
  return resolveCompanyDnaReadinessStatus(dna).showNaggingResumeStrip;
}

/** Continue CTA target on Company DNA — prefers sources, then weakest onboarding step. */
export function companyDnaContinueHrefFromWire(dna: CompanyDnaWire): string {
  const status = resolveCompanyDnaReadinessStatus(dna);
  const base = '/companydna';
  const src = countDnaSourceKinds(dna.source_files);

  if (status.phase === 'needs_bootstrap' || src.total === 0 || src.urls < 1 || src.total < DNA_MIN_SOURCE_COUNT) {
    return `${base}#company-dna-sources`;
  }

  if (status.phase === 'needs_profile') {
    const w = weakestPillar(dna.health_scores);
    if (w) {
      const stepByPillar: Partial<Record<PillarKey, string>> = {
        product: 'what_you_sell',
        icp: 'icp',
        objections: 'icp',
        competitors: 'what_you_sell',
        pricing: 'what_you_sell',
      };
      const step = stepByPillar[w.key];
      if (step) return companyDnaStepHref(step);
    }
    return `${base}#company-dna-profile-checklist`;
  }

  return `${base}#company-dna-profile-checklist`;
}
