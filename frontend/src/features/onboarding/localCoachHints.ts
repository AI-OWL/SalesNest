import type { CoachHints } from '@/features/onboarding/fetchCoachHints';

/** Canonical ids — keep aligned with `INDUSTRY_CONTEXTS` / backend `VALID_INDUSTRY_IDS`. */
const VALID_INDUSTRY_IDS = new Set([
  'automobile',
  'real_estate',
  'saas_b2b',
  'financial_services',
  'healthcare',
  'recruitment',
]);

const INDUSTRY_PLAYBOOKS: Record<
  string,
  { headline: string; bullets: string[] }
> = {
  automobile: {
    headline: 'Automotive-only enablement: from first call to delivery.',
    bullets: [
      'Training Hub and practice scenarios stay in automotive retail & fleet — showroom, phone, and digital retail.',
      'Drills cover test drives, trade-ins, payment objections, and F&I handoffs with buyer-realistic bots.',
      'Hatch and lead coaching inherit OEM/dealer context so nothing drifts into unrelated verticals.',
    ],
  },
  real_estate: {
    headline: 'Real estate sales motion — listings, buyers, and negotiations.',
    bullets: [
      'Scenarios emphasize listing conversations, open houses, buyer qualification, and offer strategy.',
      'Objection paths reflect financing, inspection, and timing — not generic B2B software talk tracks.',
      'After signup, Training Hub filters to property and mortgage-adjacent plays only.',
    ],
  },
  saas_b2b: {
    headline: 'B2B SaaS pipeline: discovery, ROI, and multi-threaded deals.',
    bullets: [
      'Practice discovery, demo storytelling, security review, and champion building — SaaS-native language.',
      'Playground scenarios avoid consumer or retail scripts; everything maps to your ICP and sales motion.',
      'Hatch content weights recurring revenue, expansion, and land-and-expand patterns.',
    ],
  },
  financial_services: {
    headline: 'Financial services — compliance-aware, trust-first selling.',
    bullets: [
      'Talk tracks stress suitability, disclosure tone, and risk framing appropriate to regulated buyers.',
      'Scenarios skip unrelated industries; coaching aligns to wealth, lending, or insurance contexts you chose.',
      'Team benchmarks compare reps within the same vertical so coaching stays apples-to-apples.',
    ],
  },
  healthcare: {
    headline: 'Healthcare & MedTech — stakeholder complexity and clinical credibility.',
    bullets: [
      'Scenarios involve clinicians, procurement, and patient-outcome narratives — not generic cold outreach.',
      'Objection handling covers budget cycles, compliance, and adoption — tuned to your vertical.',
      'Training Hub filters keep content inside healthcare; other industries never surface in your workspace.',
    ],
  },
  recruitment: {
    headline: 'Recruitment & staffing — speed, fit, and fee conversations.',
    bullets: [
      'Practice candidate marketing, client acquisition, and fee defense with staffing-realistic dialogue.',
      'Scenarios emphasize time-to-fill, replacement guarantees, and hiring-manager alignment.',
      'Hatch and Hub stay in talent and HR buying contexts — no cross-vertical noise.',
    ],
  },
};

/** Exposed for team onboarding (Screen 2) to align picks with the same heuristics as coach-hints. */
export function inferCanonicalIndustryIdFromPayload(
  payload: Record<string, unknown>
): string | null {
  return inferIndustryId(payload);
}

function inferIndustryId(payload: Record<string, unknown>): string | null {
  const tid = String(payload.industry_context_id ?? payload.industry_id ?? '').trim();
  if (VALID_INDUSTRY_IDS.has(tid)) return tid;
  const text = String(payload.industry_label ?? payload.industry ?? '').trim();
  if (!text) return null;
  const lower = text.toLowerCase();
  if (/\b(auto|car|dealership|vehicle|oem|automotive)\b/.test(lower)) return 'automobile';
  if (/(real estate|property|listing|mortgage|realtor)/.test(lower)) return 'real_estate';
  if (/\b(saas|software|b2b|cloud|subscription)\b/.test(lower)) return 'saas_b2b';
  if (/\b(bank|finance|wealth|credit|loan|insurance|fintech)\b/.test(lower))
    return 'financial_services';
  if (/\b(health|medical|clinic|patient|hospital)\b/.test(lower)) return 'healthcare';
  if (/\b(recruit|staffing|talent|hiring)\b/.test(lower)) return 'recruitment';
  return null;
}

function mergePlaybook(
  industryId: string | null,
  industryLabel: string,
  baseHeadline: string,
  baseBullets: string[]
): { headline: string; bullets: string[] } {
  if (!industryId || !INDUSTRY_PLAYBOOKS[industryId]) {
    const label = industryLabel.trim();
    if (label) {
      return {
        headline: `Locked to ${label}: your entire SalesNest workspace follows this vertical.`,
        bullets: [
          `Training Hub, Hatch, and practice scenarios only surface ${label}-relevant plays — no other industries.`,
          'Predefined scenarios and coaching tips are filtered to this vertical after login.',
          ...baseBullets.slice(0, 4),
        ],
      };
    }
    return { headline: baseHeadline, bullets: baseBullets };
  }
  const pb = INDUSTRY_PLAYBOOKS[industryId];
  const merged: string[] = [];
  for (const b of pb.bullets) {
    if (b.trim()) merged.push(b.trim());
  }
  for (const b of baseBullets) {
    if (!merged.includes(b) && merged.length < 8) merged.push(b);
  }
  return { headline: pb.headline, bullets: merged.slice(0, 8) };
}

function heuristicIndividual(payload: Record<string, unknown>): CoachHints {
  const role = String(payload.role_type ?? '').trim();
  const industry = String(payload.industry_label ?? '').trim();
  const outreach = Array.isArray(payload.outreach_types) ? payload.outreach_types : [];
  const iid = inferIndustryId(payload);

  let headline = 'We tailor practice scenarios to how you actually sell.';
  const bullets: string[] = [
    'Your vertical locks Training Hub, Hatch, and lead coaching to one industry — no switching later from the dashboard.',
    'Pick outreach channels you use weekly so goals and drills stay relevant.',
  ];
  if (industry) {
    bullets.unshift(
      `Profile label: ${industry} — we resolve this to a single industry track for every product area.`
    );
  }
  if (role === 'manager') {
    headline = 'Manager path: team coaching and benchmarks stay inside your vertical.';
    bullets.push(
      'Leading a team? Hatch ramp programs and comparisons use the same industry scope.'
    );
  }
  if (outreach.length) {
    const top = outreach
      .slice(0, 3)
      .map((x) => String(x))
      .join(', ');
    bullets.push(`Channels you selected (${top}) shape which skills we emphasize first.`);
  }
  const merged = mergePlaybook(iid, industry, headline, bullets);
  return {
    source: 'heuristic',
    headline: merged.headline,
    bullets: merged.bullets.slice(0, 8),
  };
}

function heuristicTeam(payload: Record<string, unknown>): CoachHints {
  const org = String(payload.organization_name ?? '').trim();
  const industry = String(payload.industry_label ?? '').trim();
  const size = payload.team_size;
  const iid = inferIndustryId(payload);

  let headline = 'One workspace for your whole revenue motion.';
  const bullets: string[] = [
    'Lead sources here drive Training Hub scenario mixes — always filtered to your team’s vertical.',
    'CRM connection is optional — you can wire it later without redoing onboarding.',
  ];
  if (org) bullets.unshift(`Company context stays attached to ${org} for every rep.`);
  if (industry) {
    bullets.unshift(
      `Vertical: ${industry} — Hatch, Hub, and leaderboards stay in this industry only.`
    );
  }
  try {
    const n = typeof size === 'number' ? size : parseInt(String(size), 10);
    if (!Number.isNaN(n) && n >= 20) {
      bullets.push(
        'Larger teams get more value from Hatch programs and comparison insights within the same vertical.'
      );
    }
  } catch {
    /* ignore */
  }
  const merged = mergePlaybook(iid, industry, headline, bullets);
  return {
    source: 'heuristic',
    headline: merged.headline,
    bullets: merged.bullets.slice(0, 8),
  };
}

/**
 * Offline / no-auth fallback — mirrors backend heuristics + industry playbooks.
 */
export function buildLocalCoachHints(
  path: 'individual' | 'team',
  payload: Record<string, unknown>
): CoachHints {
  return path === 'team' ? heuristicTeam(payload) : heuristicIndividual(payload);
}
