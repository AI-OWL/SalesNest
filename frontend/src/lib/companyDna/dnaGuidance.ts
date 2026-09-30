import type { CompanyDnaWire, HealthScores, ProfileStrengthDimension } from '@/types/companyDna';

/**
 * Company Information readiness — single source of truth for workspace UI.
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

/** Onboarding gap-fill / display % stored on the signed-in admin profile. */
export function onboardingDnaDisplayPctFromProfile(
  profile: { onboarding_data?: Record<string, unknown> | null } | null | undefined,
): number {
  const od = profile?.onboarding_data;
  if (!od || typeof od !== 'object') return 0;
  const direct = Math.round(Number(od.display_dna_pct) || 0);
  const gap = od.gap_report;
  const gapPct =
    gap && typeof gap === 'object'
      ? Math.round(Number((gap as { dna_pct?: number }).dna_pct) || 0)
      : 0;
  return Math.max(0, direct, gapPct);
}

/**
 * Single workspace DNA % for header, wallet card, resume strip, and admin dashboard.
 * Uses live health scores plus onboarding display % (never lower than setup progress).
 */
export function resolveWorkspaceDnaDisplayPct(
  dna: CompanyDnaWire | null | undefined,
  profile?: { onboarding_data?: Record<string, unknown> | null } | null,
): number {
  const healthOverall = clampOverallPct(dna?.health_scores?.overall);
  const onboardingPct = onboardingDnaDisplayPctFromProfile(profile);
  return Math.min(100, Math.max(healthOverall, onboardingPct));
}

/** Readiness for UI surfaces that show a % — badge/phase from health scores, pct from {@link resolveWorkspaceDnaDisplayPct}. */
export function resolveCompanyDnaWorkspaceDisplayStatus(
  dna: CompanyDnaWire,
  profile?: { onboarding_data?: Record<string, unknown> | null } | null,
): CompanyDnaReadinessStatus {
  return {
    ...resolveCompanyDnaReadinessStatus(dna),
    overallPct: resolveWorkspaceDnaDisplayPct(dna, profile),
  };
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

/** Profile-strength pillars in the order admins should complete them. */
export const DNA_PILLAR_ORDER: ProfileStrengthDimension[] = [
  'product',
  'icp',
  'objections',
  'competitors',
  'pricing',
];

export const DNA_FOCUS_QUERY_KEY = 'dna_focus';
export const DNA_ACTION_QUERY_KEY = 'dna_action';

const PROFILE_STRENGTH_COMPLETE_PCT = 100;

export function isProfileStrengthDimension(value: string): value is ProfileStrengthDimension {
  return (DNA_PILLAR_ORDER as string[]).includes(value);
}

/** First pillar below 100% in {@link DNA_PILLAR_ORDER} — the next section to finish. */
export function resolveNextIncompleteDnaDimension(dna: CompanyDnaWire): ProfileStrengthDimension | null {
  const hs = dna.health_scores ?? ({} as HealthScores);
  for (const dim of DNA_PILLAR_ORDER) {
    const score = Math.min(100, Math.max(0, Math.round(Number(hs[dim]) || 0)));
    if (score < PROFILE_STRENGTH_COMPLETE_PCT) return dim;
  }
  return null;
}

/** @deprecated Prefer {@link resolveCompanyDnaReadinessStatus}. */
export function dnaNeedsResumeStripAttention(dna: CompanyDnaWire): boolean {
  return resolveCompanyDnaReadinessStatus(dna).showNaggingResumeStrip;
}

/** Continue CTA — sources modal, then guided edit for the next incomplete profile-strength pillar. */
export function companyDnaContinueHrefFromWire(dna: CompanyDnaWire): string {
  const status = resolveCompanyDnaReadinessStatus(dna);
  const base = '/companydna';
  const src = countDnaSourceKinds(dna.source_files);

  if (status.phase === 'needs_bootstrap' || src.total === 0 || src.urls < 1 || src.total < DNA_MIN_SOURCE_COUNT) {
    return `${base}?${DNA_ACTION_QUERY_KEY}=add_source#company-dna-sources`;
  }

  if (status.phase === 'needs_profile') {
    const next = resolveNextIncompleteDnaDimension(dna);
    if (next) {
      return `${base}?${DNA_FOCUS_QUERY_KEY}=${next}#company-dna-fill-gaps`;
    }
    return `${base}#company-dna-fill-gaps`;
  }

  return `${base}#company-dna-profile-checklist`;
}
