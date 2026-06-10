import { isFirstTimeCompanyDnaOnboardingUser } from '@/lib/firstTimeCompanyDnaOnboarding';
import { getTeamOnboardingDraft, shouldOfferTeamResume } from '@/lib/teamOnboardingPersistence';
import {
  profileMustChangePassword,
  requiredPasswordChangeHref,
} from '@/lib/auth/mustChangePassword';

type MinimalUser = { is_anonymous?: boolean; email?: string | null } | null;

function isSalesRepRole(role: string | null | undefined): boolean {
  const r = (role ?? '').toLowerCase();
  return r === 'salesrep' || r === 'rep';
}

/**
 * Default navigation after login / OAuth when onboarding is still incomplete.
 * Respects an explicit `redirect` query from the login URL when safe.
 * Sales reps are invited into an existing org and never complete onboarding.
 */
export function resolvePostAuthOnboardingHref(opts: {
  redirectFromQuery: string | null | undefined;
  profile: unknown;
  user: MinimalUser;
  defaultHomeForRole: string;
  role?: string | null;
}): string {
  const { redirectFromQuery, profile, user, defaultHomeForRole, role } = opts;
  const profileRole = (profile as { role?: string } | null | undefined)?.role;
  const effectiveRole = role ?? profileRole;

  if (profileMustChangePassword(profile)) {
    return requiredPasswordChangeHref(redirectFromQuery);
  }

  if (isSalesRepRole(effectiveRole)) {
    const r = typeof redirectFromQuery === 'string' ? redirectFromQuery.trim() : '';
    if (r.startsWith('/') && !r.startsWith('//') && !r.startsWith('/onboarding')) {
      return r;
    }
    return defaultHomeForRole;
  }

  const r = typeof redirectFromQuery === 'string' ? redirectFromQuery.trim() : '';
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
