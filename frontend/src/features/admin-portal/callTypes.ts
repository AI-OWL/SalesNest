/** Buyer Bots call types. Ids match apps/api/app/voice/training_call_type.py. */
export type CallType = {
  id: 'cold_call' | 'check_in' | 'renewal' | 'gatekeeper' | 'warm_call' | 'discovery' | 'focus';
  slug: string;
  label: string;
  one: string;
  info: string;
  goal: string;
  /** Recognizes free-text call types and scenario wording. */
  match: RegExp;
};

export const CALL_TYPES: CallType[] = [
  { id: 'cold_call', slug: 'cold-calls', label: 'Cold Calls', one: 'Cold call', info: 'Reach buyers who aren’t expecting your call and earn a meeting.', goal: 'Book a follow-up meeting', match: /\bcold\b|outbound|prospecting/i },
  { id: 'check_in', slug: 'check-in-calls', label: 'Check-In Calls', one: 'Check-in call', info: 'Check in with existing customers, surface problems, and find room to grow.', goal: 'Uncover how the customer is doing and agree on a next step', match: /check[\s_-]?in|\bqbr\b|business review|account review|customer success|upsell|expansion/i },
  { id: 'renewal', slug: 'renewal-calls', label: 'Renewal Calls', one: 'Renewal call', info: 'Prove value and negotiate terms with customers up for renewal.', goal: 'Secure the renewal', match: /renew|retention|churn|lease[\s_-]?end|end of (term|lease)/i },
  { id: 'gatekeeper', slug: 'gatekeeper-calls', label: 'Gatekeeper Calls', one: 'Gatekeeper call', info: 'Get past receptionists and assistants to reach the decision maker.', goal: 'Get transferred to the decision maker', match: /gate[\s_-]?keep|receptionist|front desk|executive assistant/i },
  { id: 'warm_call', slug: 'warm-calls', label: 'Warm Calls', one: 'Warm call', info: 'Follow up with leads who have already shown interest.', goal: 'Agree on a concrete next step', match: /\bwarm\b|inbound|follow[\s_-]?up|referral|internet[\s_-]?lead|inquiry/i },
  { id: 'discovery', slug: 'discovery-calls', label: 'Discovery Calls', one: 'Discovery call', info: 'Uncover goals, pain points, budget, and who decides.', goal: 'Uncover pain, budget, and the decision process', match: /discover|qualif|needs (analysis|assessment)/i },
  { id: 'focus', slug: 'focus-calls', label: 'Focus Calls', one: 'Focus call', info: 'Short drills that go straight to one objection or moment.', goal: 'Handle the objection and move forward', match: /\bfocus\b|objection|drill|negotiat/i },
];

export const callTypeBySlug = (slug: string | null | undefined) => CALL_TYPES.find((t) => t.slug === slug) ?? null;
export const callTypeHref = (t: CallType | null) => (t ? `/admin/roleplay/${t.slug}` : '/admin/roleplay/practice');

/** The page a stored call type belongs to, or null when it fits none. */
export function callTypeOf(raw: string | null | undefined): CallType | null {
  const v = (raw ?? '').trim();
  if (!v) return null;
  return CALL_TYPES.find((t) => t.id === v) ?? CALL_TYPES.find((t) => t.match.test(v)) ?? null;
}

export const callTypeLabel = (raw: string | null | undefined) => CALL_TYPES.find((t) => t.id === raw)?.one ?? null;

/**
 * Whether a scenario written for one situation belongs on this page. Scenarios that name no
 * call type are general buyers, so they appear everywhere and the call is framed to match.
 */
export function fitsCallType(t: CallType, text: string): boolean {
  const named = CALL_TYPES.filter((x) => x.match.test(text));
  return !named.length || named.includes(t);
}
