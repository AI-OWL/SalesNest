import type { RagGapReport } from '@/features/onboarding/rag/onboardingRagApi';
import { DNA_REVIEW_COMPLETENESS_THRESHOLD } from '@/features/onboarding/teamDnaReviewFields';

export type OnboardingDnaGapHint = {
  label: string;
  sectionId?: string;
  /** Approximate overall DNA points this area can contribute when filled. */
  impactPct: number;
};

const SECTION_IMPACT: Record<string, number> = {
  company: 8,
  product: 22,
  icp: 22,
  objections: 22,
  'sales-process': 10,
  'team-culture': 8,
  'anything-else': 4,
};

const DIMENSION_HINTS: Record<string, string[]> = {
  product: [
    'Add a product deck or one-pager',
    'Describe your core offer and differentiators',
    'Include pricing or deal economics context',
  ],
  icp: [
    'Describe your ideal customer profile',
    'Name the primary buyer role',
    'List 2+ concrete buyer pain points',
  ],
  objections: [
    'List 3–5 common objections reps hear',
    'Add rebuttal talk-tracks for each objection',
    'Name top competitors and how you win',
  ],
  competitors: ['Name top competitors', 'Add differentiators for each competitor'],
  pricing: ['Add pricing context or deal structure notes'],
};

function hintsFromGapReport(report: RagGapReport | null | undefined): OnboardingDnaGapHint[] {
  if (!report?.sections?.length) return [];
  const hints: OnboardingDnaGapHint[] = [];
  for (const section of report.sections) {
    if (section.status === 'complete') continue;
    const impact = SECTION_IMPACT[section.section_id] ?? 6;
    if (section.missing_fields?.length) {
      for (const field of section.missing_fields.slice(0, 3)) {
        hints.push({ label: field, sectionId: section.section_id, impactPct: Math.max(3, Math.round(impact / 2)) });
      }
    } else {
      hints.push({
        label: `Add documents or notes for ${section.label}`,
        sectionId: section.section_id,
        impactPct: impact,
      });
    }
  }
  return hints.slice(0, 8);
}

function fallbackHints(dnaPct: number): OnboardingDnaGapHint[] {
  const hints: OnboardingDnaGapHint[] = [];
  if (dnaPct < 45) {
    hints.push(
      { label: 'Upload a company overview or pitch deck', impactPct: 12 },
      { label: 'Add product description and value props', impactPct: 15 },
      { label: 'Describe your ideal customer and buyer role', impactPct: 15 },
    );
  } else if (dnaPct < DNA_REVIEW_COMPLETENESS_THRESHOLD) {
    hints.push(
      { label: 'Add objection handling with rebuttals', impactPct: 12 },
      { label: 'Name competitors and your differentiators', impactPct: 10 },
      { label: 'Include pricing or deal economics context', impactPct: 8 },
    );
  }
  return hints;
}

export function buildOnboardingDnaGapHints(
  report: RagGapReport | null | undefined,
  dnaPct: number,
): OnboardingDnaGapHint[] {
  const fromReport = hintsFromGapReport(report);
  if (fromReport.length) return fromReport;
  if (dnaPct >= DNA_REVIEW_COMPLETENESS_THRESHOLD) return [];
  return fallbackHints(dnaPct);
}

export function dnaPctFromGapReport(report: RagGapReport | null | undefined): number {
  if (typeof report?.dna_pct === 'number') return Math.round(report.dna_pct);
  if (report?.overall === 'complete') return DNA_REVIEW_COMPLETENESS_THRESHOLD;
  if (report?.scoring_mode === 'upload_presence' && report.sections?.length) {
    const complete = report.sections.filter((s) => s.status === 'complete').length;
    return Math.min(75, Math.round((complete / report.sections.length) * 75));
  }
  return 0;
}

export { DIMENSION_HINTS };
