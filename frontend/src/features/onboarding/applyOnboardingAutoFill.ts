import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import type { OnboardingAnalyzeSourcesResult } from '@/features/onboarding/onboardingSourcesApi';
import { buildProfileEnrichmentPatch } from '@/features/onboarding/companyDnaEnrichment';
import { inferCanonicalIndustryIdFromPayload } from '@/features/onboarding/localCoachHints';
import {
  ONBOARDING_SUGGESTION_FIELDS,
  getCachedOnboardingSuggestions,
} from '@/features/onboarding/onboardingSuggestionCache';
import { heuristicOnboardingSuggestions } from '@/features/onboarding/heuristicOnboardingSuggestions';
import { pickBestSuggestion } from '@/features/onboarding/onboardingSuggestionUtils';

function setIfEmpty(current: string, next: string | undefined | null, set: (v: string) => void): boolean {
  const n = (next ?? '').trim();
  if (current.trim() || !n) return false;
  set(n);
  return true;
}

function formatObjections(lines: unknown): string {
  if (!Array.isArray(lines) || !lines.length) return '';
  return lines
    .slice(0, 6)
    .map((x) => String(x).trim())
    .filter(Boolean)
    .join('\n');
}

function formatCompetitors(text: unknown): string {
  if (typeof text !== 'string' || !text.trim()) return '';
  return text
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8)
    .join('\n');
}

export type OnboardingAutoFillHandlers = {
  getOrganizationName: () => string;
  setOrganizationName: (v: string) => void;
  getVerticalId: () => string;
  setVerticalId: (v: string) => void;
  getCustomVertical: () => string;
  setCustomVertical: (v: string) => void;
  setShowAddIndustry: (v: boolean) => void;
  setIndustrySuggestTag: (v: 'ai' | 'heuristic' | null) => void;
  getIndustrySubvertical: () => string;
  setIndustrySubvertical: (v: string) => void;
  getGeography: () => string;
  setGeography: (v: string) => void;
  getSalesTeamStructure: () => string;
  setSalesTeamStructure: (v: string) => void;
  getSellCoreProduct: () => string;
  setSellCoreProduct: (v: string) => void;
  getSellKeyFeatures: () => string;
  setSellKeyFeatures: (v: string) => void;
  getSellCompetitors: () => string;
  setSellCompetitors: (v: string) => void;
  getSellDealEconomics: () => string;
  setSellDealEconomics: (v: string) => void;
  getWhatSellingLocal: () => string;
  setWhatSellingLocal: (v: string) => void;
  setWhatSelling: (v: string) => void;
  getIcpSummary: () => string;
  setIcpSummary: (v: string) => void;
  getIcpPrimaryBuyerRole: () => string;
  setIcpPrimaryBuyerRole: (v: string) => void;
  getIcpPrimaryBuyerCares: () => string;
  setIcpPrimaryBuyerCares: (v: string) => void;
  getIcpSecondaryPersonas: () => string;
  setIcpSecondaryPersonas: (v: string) => void;
  getIcpPainPoints: () => string;
  setIcpPainPoints: (v: string) => void;
  getIcpObjections: () => string;
  setIcpObjections: (v: string) => void;
  getIcpTriggerEvents: () => string;
  setIcpTriggerEvents: (v: string) => void;
  getProcessScriptsClosing: () => string;
  setProcessScriptsClosing: (v: string) => void;
  getCultureCoreValues: () => string;
  setCultureCoreValues: (v: string) => void;
  getCultureDayOnePride: () => string;
  setCultureDayOnePride: (v: string) => void;
  getCultureOffLimits: () => string;
  setCultureOffLimits: (v: string) => void;
  getGreatTopPerformer: () => string;
  setGreatTopPerformer: (v: string) => void;
  getGreatKeyMetrics: () => string;
  setGreatKeyMetrics: (v: string) => void;
  getGreatNewHireFailure: () => string;
  setGreatNewHireFailure: (v: string) => void;
};

/** Fill empty team onboarding fields from analyzed sources (silent — no UI). */
export function applyEnrichmentAutoFill(
  enrichment: Record<string, unknown>,
  h: OnboardingAutoFillHandlers,
): void {
  const aiRaw = enrichment.ai_analysis;
  if (!aiRaw || typeof aiRaw !== 'object') return;
  const ai = aiRaw as Partial<OnboardingAnalyzeSourcesResult>;

  const pitch = [ai.core_value_proposition, ai.company_description].filter(Boolean).join(' — ').trim();
  const icp = [ai.icp_description, (ai.prospect_roles ?? []).join(', ')].filter(Boolean).join('\n').trim();

  if (setIfEmpty(h.getOrganizationName(), ai.company_description?.split('.')[0]?.split('—')[0], h.setOrganizationName)) {
    /* filled */
  }

  const patch = buildProfileEnrichmentPatch(ai as OnboardingAnalyzeSourcesResult, {
    companyName: h.getOrganizationName(),
    verticalId: h.getVerticalId(),
    customVertical: h.getCustomVertical(),
    industrySubvertical: h.getIndustrySubvertical(),
    companyStage: '',
    whatSelling: h.getWhatSellingLocal(),
    geography: h.getGeography(),
    headcountTotal: '',
  });

  if (!h.getVerticalId().trim() && (patch.verticalId || patch.industryId)) {
    const vid = patch.verticalId ?? patch.industryId ?? '';
    h.setVerticalId(vid);
    if (vid === 'other') {
      h.setShowAddIndustry(true);
      if (patch.customVertical?.trim()) h.setCustomVertical(patch.customVertical.trim());
    }
    h.setIndustrySuggestTag('ai');
  } else if (!h.getVerticalId().trim() && ai.industry?.trim()) {
    const id = inferCanonicalIndustryIdFromPayload({ industry_label: ai.industry });
    if (id) {
      h.setVerticalId(id);
      h.setIndustrySuggestTag('ai');
    }
  }

  setIfEmpty(h.getIndustrySubvertical(), patch.industrySubvertical ?? icp.slice(0, 500), h.setIndustrySubvertical);

  const industryDesc = [
    ai.industry?.trim(),
    ai.company_description?.split('.')[0]?.split('—')[0]?.trim(),
    ai.icp_description?.split('.')[0]?.trim(),
  ]
    .filter(Boolean)
    .join(' — ');
  setIfEmpty(h.getCustomVertical(), patch.customVertical ?? industryDesc.slice(0, 400), h.setCustomVertical);

  setIfEmpty(h.getGeography(), patch.geography ?? ai.market_signals, h.setGeography);

  const mergedPitch =
    (typeof enrichment.merged_pitch_for_store === 'string' && enrichment.merged_pitch_for_store.trim()) ||
    pitch;
  setIfEmpty(h.getWhatSellingLocal(), mergedPitch, (v) => {
    h.setWhatSellingLocal(v);
    h.setWhatSelling(v);
  });
  setIfEmpty(h.getSellCoreProduct(), mergedPitch, h.setSellCoreProduct);

  setIfEmpty(h.getSellKeyFeatures(), ai.analyst_snapshot ?? ai.competitive_context, h.setSellKeyFeatures);
  setIfEmpty(h.getSellCompetitors(), formatCompetitors(ai.competitive_context), h.setSellCompetitors);
  setIfEmpty(h.getSellDealEconomics(), ai.market_signals, h.setSellDealEconomics);

  setIfEmpty(h.getIcpSummary(), ai.icp_description, h.setIcpSummary);
  if (ai.prospect_roles?.length) {
    setIfEmpty(h.getIcpPrimaryBuyerRole(), ai.prospect_roles[0], h.setIcpPrimaryBuyerRole);
    if (ai.prospect_roles.length > 1) {
      setIfEmpty(h.getIcpSecondaryPersonas(), ai.prospect_roles.slice(1).join(', '), h.setIcpSecondaryPersonas);
    }
  }
  setIfEmpty(h.getIcpPrimaryBuyerCares(), ai.analyst_snapshot, h.setIcpPrimaryBuyerCares);
  setIfEmpty(h.getIcpPainPoints(), ai.gaps_and_risks, h.setIcpPainPoints);
  setIfEmpty(h.getIcpObjections(), formatObjections(ai.common_objections), h.setIcpObjections);
  setIfEmpty(h.getIcpTriggerEvents(), ai.market_signals, h.setIcpTriggerEvents);

  setIfEmpty(h.getProcessScriptsClosing(), ai.sales_methodology, h.setProcessScriptsClosing);
  setIfEmpty(h.getCultureCoreValues(), ai.org_culture_ethics, h.setCultureCoreValues);
}

const QUESTION_TO_HANDLER: Record<
  string,
  (h: OnboardingAutoFillHandlers) => { get: () => string; set: (v: string) => void } | null
> = {
  organization_name: (h) => ({ get: h.getOrganizationName, set: h.setOrganizationName }),
  industry_description: (h) => ({ get: h.getCustomVertical, set: h.setCustomVertical }),
  market_niche: (h) => ({ get: h.getIndustrySubvertical, set: h.setIndustrySubvertical }),
  geography: (h) => ({ get: h.getGeography, set: h.setGeography }),
  team_structure: (h) => ({ get: h.getSalesTeamStructure, set: h.setSalesTeamStructure }),
  ideal_customer_profile: (h) => ({ get: h.getIcpSummary, set: h.setIcpSummary }),
  primary_buyer_role: (h) => ({ get: h.getIcpPrimaryBuyerRole, set: h.setIcpPrimaryBuyerRole }),
  primary_buyer_first_call_priorities: (h) => ({
    get: h.getIcpPrimaryBuyerCares,
    set: h.setIcpPrimaryBuyerCares,
  }),
  pain_points: (h) => ({ get: h.getIcpPainPoints, set: h.setIcpPainPoints }),
  common_objections: (h) => ({ get: h.getIcpObjections, set: h.setIcpObjections }),
  secondary_personas: (h) => ({ get: h.getIcpSecondaryPersonas, set: h.setIcpSecondaryPersonas }),
  trigger_events: (h) => ({ get: h.getIcpTriggerEvents, set: h.setIcpTriggerEvents }),
  core_product_service: (h) => ({ get: h.getSellCoreProduct, set: h.setSellCoreProduct }),
  key_features_or_differentiators: (h) => ({ get: h.getSellKeyFeatures, set: h.setSellKeyFeatures }),
  top_competitors: (h) => ({ get: h.getSellCompetitors, set: h.setSellCompetitors }),
  deal_economics: (h) => ({ get: h.getSellDealEconomics, set: h.setSellDealEconomics }),
  scripts_and_closing: (h) => ({ get: h.getProcessScriptsClosing, set: h.setProcessScriptsClosing }),
  top_performer_description: (h) => ({ get: h.getGreatTopPerformer, set: h.setGreatTopPerformer }),
  key_metrics: (h) => ({ get: h.getGreatKeyMetrics, set: h.setGreatKeyMetrics }),
  new_hire_failure_reasons: (h) => ({ get: h.getGreatNewHireFailure, set: h.setGreatNewHireFailure }),
  core_values: (h) => ({ get: h.getCultureCoreValues, set: h.setCultureCoreValues }),
  day_one_pride: (h) => ({ get: h.getCultureDayOnePride, set: h.setCultureDayOnePride }),
  off_limits_topics: (h) => ({ get: h.getCultureOffLimits, set: h.setCultureOffLimits }),
};

/** Instant fill from enrichment heuristics — does not wait on step-suggestions API. */
export function applyHeuristicAutoFill(
  context: OnboardingSuggestionContext,
  h: OnboardingAutoFillHandlers,
): void {
  for (const { stepKey, questionKey } of ONBOARDING_SUGGESTION_FIELDS) {
    const resolver = QUESTION_TO_HANDLER[questionKey];
    if (!resolver) continue;
    const target = resolver(h);
    if (!target || target.get().trim()) continue;
    const best = pickBestSuggestion(heuristicOnboardingSuggestions(stepKey, questionKey, context));
    if (best) target.set(best);
  }
}

/** Apply cached / heuristic LLM suggestions to empty fields only. */
export function applySuggestionCacheAutoFill(
  context: OnboardingSuggestionContext,
  h: OnboardingAutoFillHandlers,
  touched?: ReadonlySet<string>,
): void {
  for (const { stepKey, questionKey } of ONBOARDING_SUGGESTION_FIELDS) {
    const touchKey = `${stepKey}:${questionKey}`;
    if (touched?.has(touchKey)) continue;
    const resolver = QUESTION_TO_HANDLER[questionKey];
    if (!resolver) continue;
    const target = resolver(h);
    if (!target || target.get().trim()) continue;

    const cached = getCachedOnboardingSuggestions(stepKey, questionKey);
    const fromHeuristic = heuristicOnboardingSuggestions(stepKey, questionKey, context);
    const suggestion = pickBestSuggestion([
      ...(cached?.suggestions ?? []),
      ...fromHeuristic,
    ]);
    if (suggestion?.trim()) target.set(suggestion.trim());
  }
}

export function applyAllOnboardingAutoFill(
  context: OnboardingSuggestionContext,
  h: OnboardingAutoFillHandlers,
  touched?: ReadonlySet<string>,
): void {
  if (context.enrichment && typeof context.enrichment === 'object') {
    applyEnrichmentAutoFill(context.enrichment, h);
    applyHeuristicAutoFill(context, h);
  }
  applySuggestionCacheAutoFill(context, h, touched);
}

type RagFieldLike = {
  question_key: string;
  value: string | string[] | null;
  autofill?: string;
};

/**
 * Apply document-grounded RAG values to onboarding fields. Unlike the suggestion auto-fill,
 * this can overwrite existing (auto-filled) answers — used when a user explicitly uploads a
 * document, so the freshly extracted values visibly populate the form. List values are
 * newline-joined to match the existing field formatting. Returns the question_keys applied.
 */
export function applyRagAutofillFields(
  fields: RagFieldLike[],
  h: OnboardingAutoFillHandlers,
  opts?: { overwrite?: boolean; onlyAutoApply?: boolean },
): string[] {
  const applied: string[] = [];
  for (const f of fields) {
    if (f.autofill === 'conflict') continue;
    if (opts?.onlyAutoApply && f.autofill !== 'auto_apply') continue;
    const resolver = QUESTION_TO_HANDLER[f.question_key];
    if (!resolver) continue;
    const target = resolver(h);
    if (!target) continue;

    const val = Array.isArray(f.value)
      ? f.value.map((x) => String(x).trim()).filter(Boolean).join('\n')
      : (f.value ?? '').toString();
    const clean = val.trim();
    if (!clean) continue;

    const current = target.get().trim();
    if (current === clean) continue;
    if (current && !opts?.overwrite) continue;

    target.set(clean);
    applied.push(f.question_key);
  }
  return applied;
}

