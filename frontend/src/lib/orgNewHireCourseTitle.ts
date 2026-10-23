/**
 * Canonical new-hire course title for any organization: `{org_slug}_new_hire`.
 * Mirrors backend `hatch.new_hire_program.service._course_title_from_dna`.
 */

export function orgNameToSlug(name: string): string {
  const slug = (name || '')
    .trim()
    .toLowerCase()
    .replace(/[^\w-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return (slug.slice(0, 48) || 'client');
}

/** Internal slug like `kia-coughlincars` — not a customer-facing label. */
export function looksLikeOrgSlug(name: string): boolean {
  const n = name.trim();
  if (!n || n.includes(' ')) return false;
  return /^[a-z0-9][a-z0-9_-]*$/i.test(n) && (n.includes('-') || n.includes('_'));
}

function rankOrgDisplayCandidate(name: string): number {
  const n = name.trim();
  if (!n) return -1;
  const lower = n.toLowerCase();
  if (['my company', 'company', 'your company', 'your workspace', 'client'].includes(lower)) {
    return -1;
  }
  let score = Math.min(n.length, 80);
  if (n.includes(' ')) score += 60;
  if (/[A-Z]/.test(n.slice(1))) score += 25;
  if (looksLikeOrgSlug(n)) score -= 40;
  return score;
}

export function pickBestOrgDisplayName(candidates: Array<string | null | undefined>): string | null {
  let best: string | null = null;
  let bestScore = -1;
  const seen = new Set<string>();
  for (const raw of candidates) {
    const n = (raw ?? '').trim();
    if (!n) continue;
    const key = n.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const score = rankOrgDisplayCandidate(n);
    if (score > bestScore) {
      bestScore = score;
      best = n;
    }
  }
  return best;
}

export function buildOrgNewHireCourseTitle(orgName: string): string {
  return `${orgNameToSlug(orgName)}_new_hire`;
}

/** Resolve org label from profile onboarding payload (any client). */
export function orgDisplayNameFromProfile(
  profile: { onboarding_data?: unknown; full_name?: string | null } | null | undefined,
): string | null {
  const od = profile?.onboarding_data;
  if (!od || typeof od !== 'object') return null;
  const bucket = od as Record<string, unknown>;
  const displayName = String(bucket.organization_display_name ?? '').trim();
  if (displayName) return displayName;
  const ci = bucket.company_identity;
  if (ci && typeof ci === 'object') {
    const name = String((ci as Record<string, unknown>).organization_name ?? '').trim();
    if (name) return name;
  }
  const draft = bucket.team_onboarding_draft;
  if (draft && typeof draft === 'object') {
    const dci = (draft as Record<string, unknown>).company_identity;
    if (dci && typeof dci === 'object') {
      const name = String((dci as Record<string, unknown>).organization_name ?? '').trim();
      if (name) return name;
    }
  }
  return null;
}

/**
 * Display casing for company names: first letter of each whitespace-separated
 * word is uppercase (e.g. `salesnest` → `Salesnest`, `sales nest` → `Sales Nest`).
 */
export function titleCaseCompanyName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return trimmed;
  return trimmed
    .split(/\s+/)
    .map((word) => {
      if (!word) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function resolveOrgDisplayName(input: {
  organizationName?: string | null;
  profile?: { onboarding_data?: unknown; full_name?: string | null } | null;
  companyDnaName?: string | null;
  fallback?: string;
  /** Prefer live Company Information over generic organizationName (welcome step). */
  preferDnaName?: boolean;
}): string {
  const profileName = orgDisplayNameFromProfile(input.profile);
  const dna = input.companyDnaName?.trim();
  const org = input.organizationName?.trim();
  const fallback = input.fallback?.trim() || 'Your company';

  const ordered = input.preferDnaName
    ? [dna, profileName, org]
    : [profileName, org, dna];

  return titleCaseCompanyName(pickBestOrgDisplayName(ordered) || fallback);
}
