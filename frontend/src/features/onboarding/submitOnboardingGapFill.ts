import type { RagAutofillField } from '@/features/onboarding/rag/onboardingRagApi';
import { refreshRagGapReport } from '@/features/onboarding/rag/onboardingRagApi';
import { waitForRagAutofill } from '@/features/onboarding/simplifiedTeamOnboardingSubmit';
import type { OnboardingDnaGapField } from '@/features/onboarding/buildOnboardingDnaGapHints';
import {
  DNA_REVIEW_FIELD_DEFS,
  buildDnaPatchFromReviewValues,
  buildOnboardingBlocksPatchFromReviewValues,
  initialDnaReviewValues,
  type DnaReviewValues,
} from '@/features/onboarding/teamDnaReviewFields';
import { fetchCompanyDna, patchCompanyDna, postOnboardingGapFillEvaluate } from '@/lib/api/companyDna';
import { syncOnboardingDnaDisplay } from '@/lib/onboardingComplete';
import type { RagGapReport } from '@/features/onboarding/rag/onboardingRagApi';

const RAG_KEY_TO_REVIEW_ID: Record<string, string> = {
  'company_setup.organization_name': 'company_name',
  'company_setup.organization_name_detail': 'company_name',
  'company_setup.industry_description': 'industry',
  'company_setup.industry_detail': 'industry',
  'company_setup.industry': 'industry',
  'company_setup.market_niche': 'market_niche',
  'company_setup.market_niche_detail': 'market_niche',
  'products.core_product_service': 'product_description',
  'products.one_line_pitch': 'product_description',
  'products.key_features_or_differentiators': 'key_features',
  'products.pricing_model': 'pricing_context',
  'products.deal_economics': 'pricing_context',
  'products.top_competitors': 'competitors',
  'icp.ideal_customer_profile': 'icp_description',
  'icp.primary_buyer_persona': 'buyer_role',
  'icp.primary_buyer_role': 'buyer_role',
  'icp.pain_points': 'pain_points',
  'icp.common_objections': 'objections',
  'sales_process.sales_motion': 'sales_motion',
  'sales_process.scripts_and_closing': 'scripts_closing',
  'training.top_performer_description': 'top_performer',
  'communication.core_values': 'core_values',
  'communication.day_one_pride': 'core_values',
  'company_setup.additional_notes': 'additional_notes',
};

const FIELD_ID_TO_RAG_KEYS: Record<string, string[]> = {
  company_name: ['company_setup.organization_name', 'company_setup.organization_name_detail'],
  industry: ['company_setup.industry_description', 'company_setup.industry_detail', 'company_setup.industry'],
  market_niche: ['company_setup.market_niche', 'company_setup.market_niche_detail'],
  product_description: ['products.core_product_service', 'products.one_line_pitch'],
  key_features: ['products.key_features_or_differentiators'],
  pricing_context: ['products.pricing_model', 'products.deal_economics'],
  competitors: ['products.top_competitors'],
  icp_description: ['icp.ideal_customer_profile'],
  buyer_role: ['icp.primary_buyer_persona', 'icp.primary_buyer_role'],
  pain_points: ['icp.pain_points'],
  objections: ['icp.common_objections'],
  sales_motion: ['sales_process.sales_motion'],
  scripts_closing: ['sales_process.scripts_and_closing'],
  top_performer: ['training.top_performer_description'],
  core_values: ['communication.core_values', 'communication.day_one_pride'],
  additional_notes: ['company_setup.additional_notes'],
};

const SECTION_TO_RAG_PREFIXES: Record<string, string[]> = {
  company: ['company_setup.'],
  product: ['products.'],
  icp: ['icp.'],
  objections: ['icp.common_objections', 'products.top_competitors'],
  'sales-process': ['sales_process.'],
  'team-culture': ['training.', 'communication.'],
  'anything-else': [''],
};

function ragFieldText(field: RagAutofillField | undefined): string {
  if (!field?.value) return '';
  if (Array.isArray(field.value)) return field.value.filter(Boolean).join('\n');
  return String(field.value).trim();
}

function ragTextForField(
  fields: Record<string, RagAutofillField>,
  fieldId: string,
): string {
  const keys = FIELD_ID_TO_RAG_KEYS[fieldId] ?? [];
  const parts: string[] = [];
  for (const key of keys) {
    const text = ragFieldText(fields[key]);
    if (text) parts.push(text);
  }
  if (parts.length) return parts.join('\n\n');
  for (const [key, field] of Object.entries(fields)) {
    if (RAG_KEY_TO_REVIEW_ID[key] !== fieldId) continue;
    const text = ragFieldText(field);
    if (text) parts.push(text);
  }
  return parts.join('\n\n');
}

function ragTextForSection(
  fields: Record<string, RagAutofillField>,
  sectionId: string,
): string {
  const prefixes = SECTION_TO_RAG_PREFIXES[sectionId] ?? [''];
  const parts: string[] = [];
  for (const [key, field] of Object.entries(fields)) {
    const match = prefixes.some((prefix) => (prefix ? key.startsWith(prefix) || key === prefix : true));
    if (!match) continue;
    const text = ragFieldText(field);
    if (text) parts.push(text);
  }
  return parts.join('\n\n');
}

function resolveReviewFieldId(field: OnboardingDnaGapField): string {
  if (field.fieldId === 'additional_notes' || FIELD_ID_TO_RAG_KEYS[field.fieldId]) {
    return field.fieldId;
  }
  const label = field.fieldLabel.trim().toLowerCase();
  const def = DNA_REVIEW_FIELD_DEFS.find(
    (d) =>
      d.id === field.fieldId ||
      d.label.toLowerCase() === label ||
      d.gapLabels.some((g) => g.toLowerCase() === label),
  );
  return def?.id ?? 'additional_notes';
}

/** Append new gap-fill content without wiping existing DNA text. */
export function mergeGapFieldValue(existing: string, incoming: string): string {
  const a = existing.trim();
  const b = incoming.trim();
  if (!b) return a;
  if (!a) return b;
  if (a.includes(b)) return a;
  if (b.includes(a)) return b;
  return `${a}\n\n${b}`;
}

/** Fallback when LLM eval is unavailable. */
function fallbackGapFillPct(previousPct: number, serverPct: number, content: string): number {
  const len = content.trim().length;
  const bonus = len >= 500 ? 8 : len >= 200 ? 5 : len >= 80 ? 3 : len >= 20 ? 2 : 0;
  if (serverPct > previousPct) return Math.min(100, serverPct);
  if (bonus <= 0) return previousPct;
  return Math.min(100, previousPct + bonus);
}

export type GapFillPhase = 'validating' | 'analyzing' | 'saving' | 'scoring' | 'done';

export type GapFillResult = {
  dnaPct: number;
  gapReport: RagGapReport | null;
  briefNote?: string;
};

export type GapFillIngestFn = (
  files: File[],
  opts: {
    notes?: string;
    sessionId?: string;
    fileSections?: Record<string, string>;
    sectionNotes?: Record<string, string>;
  },
) => Promise<{ jobId: string; sessionId: string } | null>;

/** Save inline gap fill: optional RAG on uploads + direct DNA patch + LLM course-readiness score. */
export async function submitOnboardingGapFill(input: {
  field: OnboardingDnaGapField;
  text: string;
  files: File[];
  sessionId: string;
  previousDnaPct: number;
  startIngest: GapFillIngestFn;
  onPhase?: (phase: GapFillPhase) => void;
}): Promise<GapFillResult> {
  const { field, text, files, sessionId, previousDnaPct, startIngest, onPhase } = input;

  const setPhase = (phase: GapFillPhase) => onPhase?.(phase);
  setPhase('validating');

  const { data: dna, error: dnaErr } = await fetchCompanyDna({ timeoutMs: 120_000 });
  if (dnaErr || !dna) throw new Error(dnaErr ?? 'Could not load Company Information');

  const reviewFieldId = resolveReviewFieldId(field);
  const baseline = initialDnaReviewValues(dna, null);
  let fieldValue = baseline[reviewFieldId] ?? '';
  let fromRag = '';

  if (files.length) {
    setPhase('analyzing');
    const fileSections: Record<string, string> = {};
    for (const file of files) {
      fileSections[file.name] = field.sectionId;
    }
    const sectionNote = text.trim()
      ? `${field.fieldLabel}: ${text.trim()}`
      : `${field.fieldLabel} context`;
    const ingest = await startIngest(files, {
      sessionId,
      fileSections,
      sectionNotes: { [field.sectionId]: sectionNote },
      notes: sectionNote,
    });
    if (!ingest) throw new Error('Could not analyze your document. Try again.');

    const ragMap = await waitForRagAutofill(ingest.jobId, ingest.sessionId, {
      timeoutMs: 180_000,
      isReady: (map) => {
        const fields = map.fields ?? {};
        return Boolean(
          ragTextForField(fields, reviewFieldId).trim() ||
            ragTextForSection(fields, field.sectionId).trim(),
        );
      },
    });
    if (!ragMap) {
      throw new Error('Document analysis timed out. Try again.');
    }
    if (ragMap.status === 'failed') {
      throw new Error('Document analysis failed. Try a different file or add text instead.');
    }
    const ragFields = { ...(ragMap?.fields ?? {}) };
    fromRag = ragTextForField(ragFields, reviewFieldId);
    if (!fromRag.trim()) {
      fromRag = ragTextForSection(ragFields, field.sectionId);
    }
    if (fromRag) {
      fieldValue = mergeGapFieldValue(fieldValue, fromRag);
    }
  }

  if (text.trim()) {
    fieldValue = mergeGapFieldValue(fieldValue, text.trim());
  }

  if (!fieldValue.trim() && files.length) {
    fieldValue = mergeGapFieldValue(
      fieldValue,
      `${field.fieldLabel} (from ${files.map((f) => f.name).join(', ')})`,
    );
  }

  if (!fieldValue.trim() && !files.length) {
    throw new Error('Add text or upload a document before saving.');
  }

  const nextValues: DnaReviewValues = { ...baseline, [reviewFieldId]: fieldValue };
  const patch = buildDnaPatchFromReviewValues(nextValues, baseline);
  const blockPatch = buildOnboardingBlocksPatchFromReviewValues(nextValues, baseline);
  if (Object.keys(blockPatch).length) {
    patch.onboarding_blocks = blockPatch;
  }

  let patched = dna;
  if (Object.keys(patch).length) {
    setPhase('saving');
    const result = await patchCompanyDna(patch, { timeoutMs: 120_000 });
    if (result.error || !result.data) throw new Error(result.error ?? 'Could not save your update');
    patched = result.data;
  } else {
    setPhase('saving');
  }

  const healthPct = Math.round(Number(patched.health_scores?.overall ?? 0));
  const gapReport = await refreshRagGapReport(sessionId);
  const gapDnaPct =
    typeof gapReport?.dna_pct === 'number' ? Math.round(gapReport.dna_pct) : 0;
  const serverPct = Math.max(healthPct, gapDnaPct);

  setPhase('scoring');
  const { data: llmEval, error: llmErr } = await postOnboardingGapFillEvaluate({
    field_id: field.fieldId,
    field_label: field.fieldLabel,
    submitted_content: fieldValue,
    previous_pct: previousDnaPct,
  });

  let dnaPct: number;
  let briefNote: string | undefined;

  if (!llmErr && llmEval) {
    dnaPct = Math.max(previousDnaPct, serverPct, llmEval.overall_pct);
    briefNote = llmEval.brief_note?.trim() || undefined;
  } else {
    dnaPct = fallbackGapFillPct(previousDnaPct, serverPct, fieldValue);
  }

  setPhase('done');

  try {
    await syncOnboardingDnaDisplay({
      dnaPct,
      gapReport: gapReport ? { ...gapReport, dna_pct: dnaPct } : { dna_pct: dnaPct },
    });
  } catch {
    /* best-effort — client state still updated below via caller */
  }

  return {
    dnaPct,
    gapReport: gapReport ? { ...gapReport, dna_pct: dnaPct } : null,
    briefNote,
  };
}
