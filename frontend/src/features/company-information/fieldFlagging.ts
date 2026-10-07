import type {
  FieldFlag,
  FlagOutdatedResult,
  OrgCompanyHealth,
  OrgFieldHealth,
} from '@/lib/api/companyInformation';

export const FLAG_REASON_MAX = 1000;
export const FLAG_CORRECTION_MAX = 2000;

/** Practice scenario kind (set when the scenario was generated) -> the field it was built from. */
const PRACTICE_SITUATION_FIELD: Record<string, string> = {
  buyer: 'icp.primary_buyer_persona',
  committee: 'icp.secondary_personas',
  pain: 'icp.pain_points',
  trigger: 'icp.trigger_events',
  objection: 'icp.common_objections',
  competitor: 'products.top_competitors',
};

/** Pre-selected field for a Practice flag; null means the rep picks ("other" or unknown kinds). */
export function practiceFieldForSituation(kind: string | null | undefined): string | null {
  if (!kind) return null;
  return PRACTICE_SITUATION_FIELD[kind.trim().toLowerCase()] ?? null;
}

/** Company DNA admin view `${step.id}.${field.key}` -> Company Information field key. */
export const DNA_STEP_FIELD_RAG_KEY: Record<string, string> = {
  'company_identity.organization_name': 'company_setup.organization_name',
  'company_identity.geography_markets': 'sales_team.geography',
  'what_you_sell.one_line_pitch': 'products.one_line_pitch',
  'what_you_sell.core_product_service': 'products.core_product_service',
  'what_you_sell.key_features_or_differentiators': 'products.key_features_or_differentiators',
  'what_you_sell.pricing_model': 'products.pricing_model',
  'what_you_sell.acv_deal_size': 'sales_process.acv_deal_size',
  'what_you_sell.sales_cycle_length': 'sales_process.sales_cycle_length',
  'what_you_sell.top_competitors': 'products.top_competitors',
  'icp.ideal_customer_profile': 'icp.ideal_customer_profile',
  'icp.primary_buyer_persona': 'icp.primary_buyer_persona',
  'icp.secondary_personas': 'icp.secondary_personas',
  'icp.pain_points': 'icp.pain_points',
  'icp.common_objections': 'icp.common_objections',
  'icp.trigger_events': 'icp.trigger_events',
  'great_looks.top_performer_description': 'training.top_performer_description',
  'great_looks.key_metrics': 'training.key_metrics',
  'great_looks.new_hire_failure_reasons': 'training.new_hire_failure_reasons',
  'culture.core_values': 'communication.core_values',
  'culture.day_one_pride': 'communication.day_one_pride',
  'culture.off_limits': 'communication.off_limits_topics',
};

export function ragKeyForDnaField(stepId: string, fieldKey: string): string | null {
  return DNA_STEP_FIELD_RAG_KEY[`${stepId}.${fieldKey}`] ?? null;
}

export function dnaFieldHealth(
  stepId: string,
  fieldKey: string,
  health: OrgCompanyHealth | null | undefined,
): OrgFieldHealth | null {
  const key = ragKeyForDnaField(stepId, fieldKey);
  return key ? health?.fields?.[key] ?? null : null;
}

export type FlagFormInput = { fieldKey: string; reason: string; correction: string };

/** Mirrors the API limits so the form can explain a problem before sending. */
export function flagFormError(input: FlagFormInput): string | null {
  if (!input.fieldKey) return 'Pick the field that looks wrong.';
  const reason = input.reason.trim();
  if (!reason) return 'Say briefly what you heard instead.';
  if (reason.length > FLAG_REASON_MAX) return `Keep the reason under ${FLAG_REASON_MAX} characters.`;
  if (input.correction.trim().length > FLAG_CORRECTION_MAX) {
    return `Keep the suggested correction under ${FLAG_CORRECTION_MAX} characters.`;
  }
  return null;
}

export function flagResultMessage(result: FlagOutdatedResult): string {
  if (!result.created) return 'You already flagged this field. An admin will review it.';
  if (result.admins_notified) return 'Thanks. Your admins were notified to review this field.';
  return 'Thanks. Added to an open flag on this field; an admin will review it.';
}

export type OpenFlagGroup = { fieldKey: string; fieldLabel: string; flags: FieldFlag[] };

/** Open flags grouped per field, oldest flag first; the deep-linked field leads. */
export function groupOpenFlags(flags: readonly FieldFlag[], highlightKey?: string | null): OpenFlagGroup[] {
  const groups = new Map<string, OpenFlagGroup>();
  for (const flag of flags) {
    if (flag.status !== 'open') continue;
    const group = groups.get(flag.field_key) ?? { fieldKey: flag.field_key, fieldLabel: flag.field_label, flags: [] };
    group.flags.push(flag);
    groups.set(flag.field_key, group);
  }
  const out = Array.from(groups.values());
  for (const g of out) g.flags.sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''));
  out.sort((a, b) => {
    if (highlightKey && (a.fieldKey === highlightKey) !== (b.fieldKey === highlightKey)) {
      return a.fieldKey === highlightKey ? -1 : 1;
    }
    return (a.flags[0]?.created_at ?? '').localeCompare(b.flags[0]?.created_at ?? '');
  });
  return out;
}

/** Field key from a notification deep link (`/companydna?flagged=<key>`), only if it is a known field. */
export function flaggedFieldFromQuery(
  value: string | null | undefined,
  knownKeys: Iterable<string>,
): string | null {
  if (!value) return null;
  for (const key of knownKeys) if (key === value) return key;
  return null;
}
