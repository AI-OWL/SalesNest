import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';

function aiAnalysis(context: OnboardingSuggestionContext): Record<string, unknown> {
  const enrich = context.enrichment;
  if (!enrich || typeof enrich !== 'object') return {};
  const ai = (enrich as Record<string, unknown>).ai_analysis;
  return ai && typeof ai === 'object' ? (ai as Record<string, unknown>) : {};
}

function identity(context: OnboardingSuggestionContext): Record<string, unknown> {
  const id = context.company_identity;
  return id && typeof id === 'object' ? (id as Record<string, unknown>) : {};
}

function block(context: OnboardingSuggestionContext, key: keyof OnboardingSuggestionContext): Record<string, unknown> {
  const b = context[key];
  return b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
}

/** Instant suggestions from enrichment , shown while LLM prefetch runs (no spinner). */
export function heuristicOnboardingSuggestions(
  stepKey: string,
  questionKey: string,
  context: OnboardingSuggestionContext,
): string[] {
  void stepKey;
  const ai = aiAnalysis(context);
  const id = identity(context);
  const sell = block(context, 'what_you_sell_block');
  const icp = block(context, 'icp_block');
  const team = block(context, 'sales_team_block');
  const process = block(context, 'sales_process_block');

  if (questionKey === 'ideal_customer_profile') {
    const fromIcp = icp.ideal_customer_profile;
    if (typeof fromIcp === 'string' && fromIcp.trim()) return [fromIcp.trim().slice(0, 500)];
    if (ai.icp_description) return [String(ai.icp_description).slice(0, 500)];
  }
  if (questionKey === 'organization_name') {
    const fromOrg = id.organization_name;
    if (typeof fromOrg === 'string' && fromOrg.trim().length >= 2) {
      return [fromOrg.trim().slice(0, 120)];
    }
    if (ai.company_description) {
      const desc = String(ai.company_description).trim();
      const first = desc.split('.')[0]?.split(/[\u2014,]/)[0]?.trim();
      if (first) return [first.slice(0, 120)];
    }
  }
  if (questionKey === 'market_niche') {
    if (typeof id.industry_subvertical === 'string' && id.industry_subvertical.trim()) {
      return [id.industry_subvertical.trim().slice(0, 300)];
    }
    if (ai.icp_description) return [String(ai.icp_description).slice(0, 500)];
  }
  if (
    (questionKey === 'one_line_pitch' || questionKey === 'core_product_service') &&
    (sell.core_product_service || ai.core_value_proposition)
  ) {
    const v = sell.core_product_service ?? ai.core_value_proposition;
    return [String(v).slice(0, 400)];
  }
  if (questionKey === 'key_features_or_differentiators') {
    const v = sell.key_features_or_differentiators ?? ai.analyst_snapshot ?? ai.competitive_context;
    if (v) return [String(v).slice(0, 400)];
  }
  if (questionKey === 'top_competitors') {
    const v = sell.top_competitors ?? ai.competitive_context;
    if (v) return [String(v).slice(0, 400)];
    if (Array.isArray(ai.competitors)) {
      return ai.competitors.slice(0, 4).map((x) => String(x).slice(0, 120));
    }
  }
  if (questionKey === 'deal_economics') {
    const v = sell.deal_economics ?? ai.market_signals;
    if (v) return [String(v).slice(0, 400)];
  }
  if (questionKey === 'common_objections' && Array.isArray(ai.common_objections)) {
    return ai.common_objections.slice(0, 4).map((x) => String(x).slice(0, 200));
  }
  if (questionKey === 'pain_points' && ai.gaps_and_risks) {
    return [String(ai.gaps_and_risks).slice(0, 400)];
  }
  if (questionKey === 'trigger_events' && ai.market_signals) {
    return [String(ai.market_signals).slice(0, 300)];
  }
  if (questionKey === 'secondary_personas' && Array.isArray(ai.prospect_roles) && ai.prospect_roles.length > 1) {
    return [ai.prospect_roles.slice(1).join(', ').slice(0, 300)];
  }
  if (questionKey === 'primary_buyer_first_call_priorities' && ai.analyst_snapshot) {
    return [String(ai.analyst_snapshot).slice(0, 400)];
  }
  if (questionKey === 'scripts_and_closing') {
    const v = process.scripts_and_closing ?? ai.sales_methodology;
    if (v) return [String(v).slice(0, 400)];
  }
  if (questionKey === 'geography') {
    const v = team.geography_markets ?? id.geography_markets ?? ai.market_signals;
    if (typeof v === 'string' && v.trim()) return [v.trim().slice(0, 300)];
  }
  if (questionKey === 'team_structure' && typeof team.team_structure === 'string' && team.team_structure.trim()) {
    return [team.team_structure.trim().slice(0, 300)];
  }
  if (questionKey === 'primary_buyer_role') {
    const fromIcp = icp.primary_buyer_role;
    if (typeof fromIcp === 'string' && fromIcp.trim()) return [fromIcp.trim().slice(0, 200)];
    if (Array.isArray(ai.prospect_roles) && ai.prospect_roles.length) {
      return [String(ai.prospect_roles[0]).slice(0, 200)];
    }
  }
  if (questionKey === 'organization_name_detail' && ai.company_description) {
    return [String(ai.company_description).slice(0, 600)];
  }
  if (questionKey === 'industry_description') {
    const parts = [
      ai.industry,
      ai.company_description ? String(ai.company_description).split('.')[0]?.trim() : '',
      ai.icp_description ? String(ai.icp_description).split('.')[0]?.trim() : '',
    ].filter(Boolean);
    if (parts.length) return [parts.join(' , ').slice(0, 400)];
  }
  if (questionKey === 'industry_detail') {
    const parts = [
      ai.industry,
      ai.company_description,
      ai.analyst_snapshot,
      ai.competitive_context,
      ai.icp_description,
      ai.market_signals,
    ].filter(Boolean);
    if (parts.length) return [parts.join('\n\n').slice(0, 1200)];
  }
  if (questionKey === 'market_niche_detail') {
    const parts = [ai.icp_description, ai.market_signals, ai.analyst_snapshot].filter(Boolean);
    if (parts.length) return [parts.join('\n').slice(0, 800)];
  }
  if (questionKey === 'core_values' && ai.org_culture_ethics) {
    return [String(ai.org_culture_ethics).slice(0, 600)];
  }
  if (questionKey === 'day_one_pride' && ai.org_culture_ethics) {
    return [String(ai.org_culture_ethics).slice(0, 500)];
  }
  if (questionKey === 'off_limits_topics' && ai.gaps_and_risks) {
    return [String(ai.gaps_and_risks).slice(0, 500)];
  }
  if (questionKey === 'top_performer_description' && ai.sales_methodology) {
    return [String(ai.sales_methodology).slice(0, 600)];
  }
  if (questionKey === 'key_metrics' && ai.market_signals) {
    return [String(ai.market_signals).slice(0, 400)];
  }
  if (questionKey === 'new_hire_failure_reasons' && ai.gaps_and_risks) {
    return [String(ai.gaps_and_risks).slice(0, 500)];
  }

  const pitch = context.enrichment?.merged_pitch_for_store;
  if (questionKey === 'core_product_service' && typeof pitch === 'string' && pitch.trim()) {
    return [pitch.trim().slice(0, 400)];
  }

  return [];
}
