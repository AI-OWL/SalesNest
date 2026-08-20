import type { OrgTrainingReadiness } from '@/lib/api/orgReadiness';
import type {
  ProfileStrengthDimension,
  ProfileStrengthGapItemWire,
  ProfileStrengthGapsWire,
} from '@/types/companyDna';
import type { AnalyticsTone } from '@/components/analytics/analyticsUi';

export const DNA_GAP_THRESHOLD = 80;

export const DNA_AREA_LABELS: Record<ProfileStrengthDimension, string> = {
  product: 'Product',
  objections: 'Objections',
  icp: 'ICP',
  competitors: 'Competitors',
  pricing: 'Pricing',
};

export const DNA_AREA_ORDER: ProfileStrengthDimension[] = [
  'product',
  'objections',
  'icp',
  'competitors',
  'pricing',
];

export type DnaAreaHealth = 'strong' | 'solid' | 'gap';

export type DnaAreaRow = {
  key: ProfileStrengthDimension;
  label: string;
  score: number;
  health: DnaAreaHealth;
  onTrack: boolean;
};

export type DnaGapRow = ProfileStrengthGapItemWire & {
  health: DnaAreaHealth;
};

export type DnaSummary = {
  overallPct: number;
  remainingGain: number;
  gapCount: number;
  onTrackCount: number;
  orgReady: boolean;
  hasPublishedCourse: boolean;
  publishedCourseCount: number;
  dnaThreshold: number;
  ragJobsThisMonth: number;
  hasGaps: boolean;
  coachTips: string[];
  worstArea: DnaAreaRow | null;
};

export function scoreHealth(score: number): DnaAreaHealth {
  if (score >= DNA_GAP_THRESHOLD) return 'strong';
  if (score >= 60) return 'solid';
  return 'gap';
}

export function scoreTone(score: number): AnalyticsTone {
  if (score >= DNA_GAP_THRESHOLD) return 'green';
  if (score >= 60) return 'amber';
  return 'red';
}

export function scoreFill(score: number): string {
  if (score >= DNA_GAP_THRESHOLD) return 'var(--g)';
  if (score >= 60) return 'var(--a)';
  return 'var(--r)';
}

export function healthFill(health: DnaAreaHealth): string {
  if (health === 'strong') return 'var(--g)';
  if (health === 'solid') return 'var(--a)';
  return 'var(--r)';
}

export function buildAreaRows(gaps: ProfileStrengthGapsWire | null): DnaAreaRow[] {
  const scores = gaps?.health_scores;
  return DNA_AREA_ORDER.map((key) => {
    const score = scores ? Math.round(Number(scores[key] ?? 0)) : 0;
    const health = scoreHealth(score);
    return {
      key,
      label: DNA_AREA_LABELS[key],
      score,
      health,
      onTrack: score >= DNA_GAP_THRESHOLD,
    };
  });
}

export function buildGapRows(gaps: ProfileStrengthGapsWire | null): DnaGapRow[] {
  const items = gaps?.gaps ?? [];
  return [...items]
    .map((g) => ({ ...g, health: scoreHealth(g.score) }))
    .sort((a, b) => a.score - b.score || b.potential_gain - a.potential_gain);
}

export function buildDnaSummary(
  gaps: ProfileStrengthGapsWire | null,
  readiness: OrgTrainingReadiness | null,
  ragJobsThisMonth: number,
): DnaSummary {
  const areas = buildAreaRows(gaps);
  const gapItems = buildGapRows(gaps);
  const overallPct = Math.round(gaps?.overall ?? readiness?.dna_pct ?? 0);
  const onTrackCount = areas.filter((a) => a.onTrack).length;
  const worstArea =
    [...areas].sort((a, b) => a.score - b.score).find((a) => a.score < DNA_GAP_THRESHOLD) ??
    [...areas].sort((a, b) => a.score - b.score)[0] ??
    null;

  return {
    overallPct,
    remainingGain: gaps?.remaining ?? 0,
    gapCount: gapItems.length || areas.filter((a) => !a.onTrack).length,
    onTrackCount,
    orgReady: readiness?.ready ?? false,
    hasPublishedCourse: readiness?.has_published_course ?? false,
    publishedCourseCount: readiness?.published_course_count ?? 0,
    dnaThreshold: readiness?.thresholds.dna_pct_min ?? 80,
    ragJobsThisMonth,
    hasGaps: Boolean(gaps),
    coachTips: gaps?.coach_tips ?? [],
    worstArea,
  };
}

export function truncateMissing(items: string[], max = 3): string {
  if (items.length === 0) return '—';
  const shown = items.slice(0, max);
  const tail = items.length > max ? ` +${items.length - max} more` : '';
  return `${shown.join(', ')}${tail}`;
}
