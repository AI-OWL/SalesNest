import type { RagAutofillField } from '@/features/onboarding/rag/onboardingRagApi';
import { refreshRagGapReport } from '@/features/onboarding/rag/onboardingRagApi';
import { waitForRagAutofill } from '@/features/onboarding/simplifiedTeamOnboardingSubmit';
import type { OnboardingDnaGapField } from '@/features/onboarding/buildOnboardingDnaGapHints';
import {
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
  'company_setup.industry': 'industry',
  'company_setup.market_niche': 'market_niche',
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
};

const FIELD_ID_TO_RAG_KEYS: Record<string, string[]> = {
  company_name: ['company_setup.organization_name'],
  industry: ['company_setup.industry'],
  market_niche: ['company_setup.market_niche'],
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
  return parts.join('\n\n');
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

  const { data: dna, error: dnaErr } = await fetchCompanyDna();
  if (dnaErr || !dna) throw new Error(dnaErr ?? 'Could not load Company DNA');

  const baseline = initialDnaReviewValues(dna, null);
  let fieldValue = baseline[field.fieldId] ?? '';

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
      timeoutMs: 120_000,
    });
    if (ragMap?.status === 'failed') {
      throw new Error('Document analysis failed. Try a different file or add text instead.');
    }
    const fromRag = ragTextForField(ragMap?.fields ?? {}, field.fieldId);
    if (fromRag) {
      fieldValue = mergeGapFieldValue(fieldValue, fromRag);
    }
  }

  if (text.trim()) {
    fieldValue = mergeGapFieldValue(fieldValue, text.trim());
  }

  if (!fieldValue.trim() && !files.length) {
    throw new Error('Add text or upload a document before saving.');
  }

  const nextValues: DnaReviewValues = { ...baseline, [field.fieldId]: fieldValue };
  const patch = buildDnaPatchFromReviewValues(nextValues, baseline);
  const blockPatch = buildOnboardingBlocksPatchFromReviewValues(nextValues, baseline);
  if (Object.keys(blockPatch).length) {
    patch.onboarding_blocks = blockPatch;
  }

  if (!Object.keys(patch).length) {
    throw new Error('Nothing new to save for this field.');
  }

  setPhase('saving');
  const { data: patched, error: patchErr } = await patchCompanyDna(patch);
  if (patchErr || !patched) throw new Error(patchErr ?? 'Could not save your update');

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
    /* best-effort , client state still updated below via caller */
  }

  return {
    dnaPct,
    gapReport: gapReport ? { ...gapReport, dna_pct: dnaPct } : null,
    briefNote,
  };
}
