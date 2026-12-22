import type { RagGapReport } from '@/features/onboarding/rag/onboardingRagApi';
import {
  DNA_REVIEW_COMPLETENESS_THRESHOLD,
  DNA_REVIEW_FIELD_DEFS,
  initialDnaReviewValues,
} from '@/features/onboarding/teamDnaReviewFields';
import type { TeamDocumentUploadSectionId } from '@/features/onboarding/teamDocumentUploadSections';
import type { CompanyDnaWire } from '@/types/companyDna';

export type OnboardingDnaGapField = {
  /** Review field id (teamDnaReviewFields) when mapped. */
  fieldId: string;
  sectionId: TeamDocumentUploadSectionId;
  sectionTitle: string;
  fieldLabel: string;
  /** Review question shown as the actionable prompt. */
  prompt: string;
  placeholder: string;
};

export type OnboardingDnaGapGroup = {
  id: string;
  title: string;
  fields: OnboardingDnaGapField[];
};

const SECTION_COPY: Record<string, { title: string }> = {
  company: { title: 'Company overview' },
  product: { title: 'Products & services' },
  icp: { title: 'Ideal customers' },
  objections: { title: 'Objections & competitors' },
  'sales-process': { title: 'Sales process' },
  'team-culture': { title: 'Team & training' },
  'anything-else': { title: 'Additional context' },
};

function fieldDefForGapLabel(label: string) {
  const trimmed = label.trim();
  return DNA_REVIEW_FIELD_DEFS.find((def) => def.gapLabels.some((g) => g === trimmed));
}

function gapFieldFromLabel(
  sectionId: string,
  sectionLabel: string,
  label: string,
): OnboardingDnaGapField {
  const def = fieldDefForGapLabel(label);
  const copy = SECTION_COPY[sectionId];
  return {
    fieldId: def?.id ?? `${sectionId}-${label.replace(/\s+/g, '-').toLowerCase()}`,
    sectionId: sectionId as TeamDocumentUploadSectionId,
    sectionTitle: copy?.title ?? sectionLabel,
    fieldLabel: label,
    prompt: def?.question ?? `Add ${label.toLowerCase()}`,
    placeholder: def?.placeholder ?? `Describe ${label.toLowerCase()}`,
  };
}

function fieldsFromGapReport(report: RagGapReport | null | undefined): OnboardingDnaGapField[] {
  if (!report?.sections?.length) return [];
  const items: OnboardingDnaGapField[] = [];
  for (const section of report.sections) {
    if (section.status === 'complete') continue;
    const missing = (section.missing_fields ?? []).map((l) => l.trim()).filter(Boolean);
    if (missing.length > 0) {
      for (const label of missing) {
        items.push(gapFieldFromLabel(section.section_id, section.label, label));
      }
      continue;
    }
    if (report.scoring_mode === 'upload_presence') {
      const defs = DNA_REVIEW_FIELD_DEFS.filter((def) => def.uploadSectionId === section.section_id);
      for (const def of defs.slice(0, 3)) {
        items.push(
          gapFieldFromLabel(section.section_id, section.label, def.gapLabels[0] ?? def.label),
        );
      }
    }
  }
  return items;
}

function fallbackFields(dnaPct: number): OnboardingDnaGapField[] {
  if (dnaPct >= DNA_REVIEW_COMPLETENESS_THRESHOLD) return [];
  const priorityIds =
    dnaPct < 30
      ? ['industry', 'product_description', 'icp_description', 'market_niche']
      : ['pricing_context', 'objections', 'competitors', 'sales_motion'];
  return DNA_REVIEW_FIELD_DEFS.filter((def) => priorityIds.includes(def.id)).map((def) =>
    gapFieldFromLabel(def.uploadSectionId, def.sectionTitle, def.gapLabels[0] ?? def.label),
  );
}

/** Pinpointed missing DNA fields with review questions (from gap_report.missing_fields). */
export function buildOnboardingDnaGapFields(
  report: RagGapReport | null | undefined,
  dnaPct: number,
  excludeFieldIds?: Set<string>,
): OnboardingDnaGapField[] {
  const fromReport = fieldsFromGapReport(report);
  const filtered = excludeFieldIds?.size
    ? fromReport.filter((f) => !excludeFieldIds.has(f.fieldId))
    : fromReport;
  if (filtered.length) return filtered;
  const fallback = fallbackFields(dnaPct);
  return excludeFieldIds?.size
    ? fallback.filter((f) => !excludeFieldIds.has(f.fieldId))
    : fallback;
}

const ENHANCEMENT_FIELD_IDS = [
  'key_features',
  'pricing_context',
  'pain_points',
  'competitors',
  'scripts_closing',
  'top_performer',
  'core_values',
  'buyer_role',
  'sales_motion',
  'additional_notes',
] as const;

export const DNA_ENHANCEMENT_FIELD_IDS: ReadonlySet<string> = new Set(ENHANCEMENT_FIELD_IDS);

/** Optional fields to strengthen DNA after the 80% review gate (not required to continue). */
export function buildOnboardingDnaEnhancementFields(
  report: RagGapReport | null | undefined,
  dnaPct: number,
  excludeFieldIds?: Set<string>,
): OnboardingDnaGapField[] {
  if (dnaPct < DNA_REVIEW_COMPLETENESS_THRESHOLD) return [];

  const fromReport = fieldsFromGapReport(report).filter(
    (f) => !excludeFieldIds?.has(f.fieldId),
  );
  if (fromReport.length) return fromReport.slice(0, 6);

  return DNA_REVIEW_FIELD_DEFS.filter(
    (def) =>
      ENHANCEMENT_FIELD_IDS.includes(def.id as (typeof ENHANCEMENT_FIELD_IDS)[number]) &&
      !excludeFieldIds?.has(def.id),
  )
    .map((def) =>
      gapFieldFromLabel(def.uploadSectionId, def.sectionTitle, def.gapLabels[0] ?? def.label),
    )
    .slice(0, 6);
}

/** Human-readable labels for unanswered enhancement fields (Company Information / dashboard reminders). */
export function dnaEnhancementReminderLabels(
  report: RagGapReport | null | undefined,
  dnaPct: number,
  excludeFieldIds?: Set<string>,
): string[] {
  return buildOnboardingDnaEnhancementFields(report, dnaPct, excludeFieldIds).map(
    (f) => f.fieldLabel,
  );
}

/** Unfilled optional DNA fields from live workspace wire (for Company Information page). */
export function buildDnaEnhancementRemindersFromWire(
  dna: CompanyDnaWire | null,
  onboardingData?: Record<string, unknown> | null,
): string[] {
  if (!dna) return [];
  const overall = Math.min(
    100,
    Math.max(0, Math.round(Number(dna.health_scores?.overall) || 0)),
  );
  if (overall < DNA_REVIEW_COMPLETENESS_THRESHOLD) return [];

  const values = initialDnaReviewValues(dna, onboardingData ?? null);
  const filledIds = new Set(
    DNA_REVIEW_FIELD_DEFS.filter((def) => (values[def.id] ?? '').trim().length > 0).map(
      (def) => def.id,
    ),
  );

  return dnaEnhancementReminderLabels(null, overall, filledIds);
}

export function missingFieldsForUploadSection(
  report: RagGapReport | null | undefined,
  sectionId: TeamDocumentUploadSectionId,
  dnaPct = 0,
): OnboardingDnaGapField[] {
  return buildOnboardingDnaGapFields(report, dnaPct).filter((f) => f.sectionId === sectionId);
}

export function buildOnboardingDnaGapGroups(
  report: RagGapReport | null | undefined,
  dnaPct: number,
): OnboardingDnaGapGroup[] {
  const fields = buildOnboardingDnaGapFields(report, dnaPct);
  const groups = new Map<string, OnboardingDnaGapGroup>();
  for (const field of fields) {
    const existing = groups.get(field.sectionId);
    if (existing) {
      existing.fields.push(field);
    } else {
      groups.set(field.sectionId, {
        id: field.sectionId,
        title: field.sectionTitle,
        fields: [field],
      });
    }
  }
  return Array.from(groups.values()).slice(0, 6);
}

export function dnaPctFromGapReport(report: RagGapReport | null | undefined): number {
  if (report?.scoring_mode === 'dna_health' && typeof report.dna_pct === 'number') {
    return Math.min(100, Math.round(report.dna_pct));
  }
  if (typeof report?.dna_pct === 'number') return Math.min(100, Math.round(report.dna_pct));
  if (report?.overall === 'complete') return DNA_REVIEW_COMPLETENESS_THRESHOLD;
  return 0;
}

/** Single source of truth for displayed DNA % — never drops below a prior step value. */
export function resolveDisplayDnaPct(input: {
  propPct?: number;
  livePct?: number;
  gapReport?: RagGapReport | null;
}): number {
  const fromGap = dnaPctFromGapReport(input.gapReport);
  return Math.min(
    100,
    Math.max(0, Math.round(Math.max(input.propPct ?? 0, input.livePct ?? 0, fromGap))),
  );
}

export function notesPlaceholderForGapFields(fields: OnboardingDnaGapField[]): string {
  if (!fields.length) return '';
  if (fields.length === 1) {
    return fields[0].placeholder;
  }
  return fields.map((f) => `${f.fieldLabel}: ${f.placeholder}`).join('\n');
}
