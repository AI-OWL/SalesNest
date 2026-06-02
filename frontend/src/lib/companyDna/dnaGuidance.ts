import type { CompanyDnaWire, HealthScores } from '@/types/companyDna';

/** Overall score at which workspace DNA card shows “Ready” and top resume strip stops nagging. */
export const DNA_READY_OVERALL_PCT = 80;

export type WorkspaceDnaPillarKey = 'product' | 'objections' | 'competitors' | 'icp';

const PILLAR_TO_ONBOARDING_STEP: Record<WorkspaceDnaPillarKey, string> = {
  product: 'what_you_sell',
  objections: 'icp',
  competitors: 'what_you_sell',
  icp: 'icp',
};

export function isDnaOverallReady(overall: number | null | undefined): boolean {
  const o = Math.min(100, Math.max(0, Math.round(Number(overall) || 0)));
  return o >= DNA_READY_OVERALL_PCT;
}

export function companyDnaPillarHref(pillar: WorkspaceDnaPillarKey): string {
  const step = PILLAR_TO_ONBOARDING_STEP[pillar];
  return `/companydna#company-dna-step-${step}`;
}

export function companyDnaStepHref(stepId: string): string {
  return `/companydna#company-dna-step-${stepId}`;
}

function countSourceKinds(files: Record<string, unknown>[]) {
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

/**
 * Whether the global DNA resume strip should show (library, settings, etc.).
 * Weak pillars alone do not trigger the strip once overall is “ready”.
 */
export function dnaNeedsResumeStripAttention(dna: CompanyDnaWire): boolean {
  if (!dna.dna_built_at) return true;
  const overall = Math.min(100, Math.max(0, Number(dna.health_scores.overall) || 0));
  if (!isDnaOverallReady(overall)) return true;
  const src = countSourceKinds(dna.source_files);
  if (src.total < 2) return true;
  return false;
}

/** Continue CTA target on Company DNA — prefers sources, then weakest onboarding step. */
export function companyDnaContinueHrefFromWire(dna: CompanyDnaWire): string {
  const base = '/companydna';
  const src = countSourceKinds(dna.source_files);
  if (!dna.dna_built_at || src.total === 0 || src.urls < 1 || src.total < 2) {
    return `${base}#company-dna-sources`;
  }
  const hs = dna.health_scores;
  const overall = Math.min(100, Math.max(0, Number(hs.overall) || 0));
  if (!isDnaOverallReady(overall)) {
    const w = weakestPillar(hs);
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
