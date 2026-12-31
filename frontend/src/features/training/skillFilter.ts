/** `/training?skill=` filter for the five unified skills in analytics_v2/overview_kpis.py. */

// ponytail: scenarios carry no skill key, so this matches wording and tags. Use a stored key once scenarios have one.
const SKILL_FILTERS = {
  payment: {
    label: 'Payment objections',
    match: /payment|pric|budget|expensive|too much|afford|discount|financ|\blease\b|monthly|\bcost|negotiat/i,
  },
  trade_in: { label: 'Trade in pushback', match: /trade[\s_-]?in|\btrad(e|ing)\b|apprais|payoff|negative equity/i },
  product: {
    label: 'Product knowledge',
    match: /product|feature|\btrims?\b|walk[\s-]?around|\bspecs?\b|compar|cross[\s-]?shop|competit|value|\bdemo\b|consultative|research|\bev\b/i,
  },
  appointment: {
    label: 'Appointments',
    match: /appointment|phone|cold[\s-]?call|outbound|inbound|internet[\s-]?lead|follow[\s-]?up|clos(e|ing)|schedul|book/i,
  },
  discovery: {
    label: 'Needs discovery',
    match: /discover|needs|qualif|just[\s-]?looking|brows|first[\s-]?time|walk[\s-]?in|pain|question|icp/i,
  },
} as const;

export type SkillKey = keyof typeof SKILL_FILTERS;
export type SkillFilter = { key: SkillKey; label: string; match: RegExp };

export function parseSkillFilter(raw: string | null | undefined): SkillFilter | null {
  if (!raw || !Object.prototype.hasOwnProperty.call(SKILL_FILTERS, raw)) return null;
  const key = raw as SkillKey;
  return { key, ...SKILL_FILTERS[key] };
}

export function scenarioMatchesSkill(
  s: { title: string; description?: string | null; tags?: string[] | null; focus_ids?: string[] | null },
  skill: SkillFilter,
): boolean {
  return skill.match.test([s.title, s.description ?? '', ...(s.tags ?? []), ...(s.focus_ids ?? [])].join(' '));
}

export const skillPracticeHref = (key: SkillKey) => `/training?skill=${key}#training-hub-practice`;
