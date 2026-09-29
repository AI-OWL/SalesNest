/** Team onboarding step 9 — user must confirm Company Information before onboarding is complete. */

export function profileNeedsDnaReview(profile: unknown): boolean {
  if (!profile || typeof profile !== 'object') return false;
  const row = profile as {
    onboarding_completed?: boolean;
    onboarding_data?: { dna_review_pending?: boolean } | null;
  };
  if (row.onboarding_completed) return false;
  const od = row.onboarding_data;
  if (!od || typeof od !== 'object' || Array.isArray(od)) return false;
  return od.dna_review_pending === true;
}

export const TEAM_DNA_REVIEW_PATH = '/onboarding/team/review';

export const TEAM_ONBOARDING_STEP10_PATH = '/library/create?cohort=new_hire&from=onboarding';

export function teamDnaReviewHref(orgId?: string | null): string {
  const org = typeof orgId === 'string' ? orgId.trim() : '';
  return org ? `${TEAM_DNA_REVIEW_PATH}?org=${encodeURIComponent(org)}` : TEAM_DNA_REVIEW_PATH;
}

/** Paths allowed while DNA review is pending (team flow + auth). */
export function dnaReviewGateAllowedPath(
  pathname: string,
  searchParams?: { get(name: string): string | null } | null,
): boolean {
  const path = (pathname.split('?')[0] ?? '').trim();
  if (path.startsWith('/onboarding/team')) return true;
  if (path.startsWith('/onboarding/owner')) return true;
  if (path.startsWith('/auth/')) return true;
  void searchParams;
  return false;
}
