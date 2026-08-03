/**
 * Read block types for new-hire modules 5 to 13 (Discovery → Live Readiness).
 * Keep in sync with `NEW_HIRE_MODULE_SPECS` in backend new_hire_course.py.
 */

export const SALES_RAMP_READ_SCREEN_TYPES = [
  "read_discovery_purpose",
  "read_discovery_questions",
  "read_discovery_listening",
  "read_discovery_pain_motivation",
  "read_discovery_rapport",
  "read_discovery_flow",
  "read_discovery_examples",
  "read_discovery_practice_intro",
  "read_solutions_positioning",
  "read_solutions_pain_value",
  "read_solutions_simplicity",
  "read_solutions_confidence",
  "read_solutions_examples",
  "read_solutions_practice_intro",
  "read_objection_understanding",
  "read_objection_listening",
  "read_objection_common",
  "read_objection_confidence",
  "read_objection_redirect",
  "read_objection_examples",
  "read_objection_practice_intro",
  "read_close_signals",
  "read_close_commitment",
  "read_close_confidence",
  "read_close_hesitation",
  "read_close_examples",
  "read_close_practice_intro",
  "read_voicemail_structure",
  "read_voicemail_delivery",
  "read_voicemail_concise",
  "read_voicemail_examples",
  "read_voicemail_practice_intro",
  "read_followup_purpose",
  "read_followup_timing",
  "read_followup_styles",
  "read_followup_organized",
  "read_followup_relationships",
  "read_followup_examples",
  "read_followup_practice_intro",
  "read_mindset_growth",
  "read_mindset_rejection",
  "read_mindset_emotional",
  "read_mindset_confidence",
  "read_mindset_discipline",
  "read_mindset_examples",
  "read_mindset_practice_intro",
  "read_advanced_discovery",
  "read_advanced_multistakeholder",
  "read_advanced_negotiation",
  "read_advanced_behavior",
  "read_advanced_personalities",
  "read_advanced_examples",
  "read_advanced_practice_intro",
  "read_live_preparing",
  "read_live_flow_review",
  "read_live_breakdowns",
  "read_live_expectations",
  "read_live_mock",
  "read_live_examples",
  "read_live_practice_intro",
] as const;

export type SalesRampReadScreenType = (typeof SALES_RAMP_READ_SCREEN_TYPES)[number];

const SALES_RAMP_READ_SET = new Set<string>(SALES_RAMP_READ_SCREEN_TYPES);

export function isSalesRampReadScreenType(type: string): type is SalesRampReadScreenType {
  return SALES_RAMP_READ_SET.has(type);
}
