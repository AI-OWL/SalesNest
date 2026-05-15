import { isFirstTimeCompanyDnaOnboardingUser } from '@/lib/firstTimeCompanyDnaOnboarding';
import { getTeamOnboardingDraft, shouldOfferTeamResume } from '@/lib/teamOnboardingPersistence';
import type { UserRole } from '@/store/authStore';

type MinimalUser = { is_anonymous?: boolean; email?: string | null } | null;

/**
 * Default navigation after login / OAuth when onboarding is still incomplete.
 * Respects an explicit `redirect` query from the login URL when safe.
 */
export function resolvePostAuthOnboardingHref(opts: {
  redirectFromQuery: string | null | undefined;
  profile: unknown;
  user: MinimalUser;
  defaultHomeForRole: string;
  /** When set, sales reps never get sent into owner/admin onboarding flows. */
  role?: UserRole | null;
}): string {
  const { redirectFromQuery, profile, user, defaultHomeForRole, role } = opts;
  const r = typeof redirectFromQuery === 'string' ? redirectFromQuery.trim() : '';

  if (user && !user.is_anonymous && role === 'salesrep') {
    if (r.startsWith('/') && !r.startsWith('//') && !r.startsWith('/onboarding')) {
      return r;
    }
    return defaultHomeForRole;
  }

  if (r.startsWith('/') && !r.startsWith('//')) {
    return r;
  }
  if (!user || user.is_anonymous) return defaultHomeForRole;
  const p = profile as { onboarding_completed?: boolean } | null | undefined;
  if (p?.onboarding_completed) return defaultHomeForRole;
  if (isFirstTimeCompanyDnaOnboardingUser(profile as { email?: string | null } | null, user))
    return '/onboarding/company-dna';
  const draft = getTeamOnboardingDraft(profile as Record<string, unknown>);
  if (draft && shouldOfferTeamResume(draft)) return '/onboarding/team';
  return '/onboarding';
}
