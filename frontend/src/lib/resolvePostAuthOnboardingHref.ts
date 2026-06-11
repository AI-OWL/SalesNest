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

function parseSafeRedirect(redirectFromQuery: string | null | undefined): string | null {
  const r = typeof redirectFromQuery === 'string' ? redirectFromQuery.trim() : '';
  if (!r.startsWith('/') || r.startsWith('//')) return null;
  return r;
}

/** True for `/onboarding` and nested onboarding routes. */
export function isOnboardingPath(path: string): boolean {
  const pathname = path.split('?')[0]?.split('#')[0] ?? path;
  return pathname === '/onboarding' || pathname.startsWith('/onboarding/');
}

function isOnboardingPathPicker(path: string): boolean {
  const pathname = path.split('?')[0]?.split('#')[0] ?? path;
  return pathname === '/onboarding';
}

/**
 * Where incomplete onboarding should start — resumes team draft when present.
 */
export function resolveIncompleteOnboardingEntryHref(
  profile: unknown,
  user: MinimalUser,
): string {
  if (isFirstTimeCompanyDnaOnboardingUser(profile as { email?: string | null } | null, user)) {
    return '/onboarding/company-dna';
  }

  const draft = getTeamOnboardingDraft(profile as Record<string, unknown>);
  if (draft && shouldOfferTeamResume(draft)) return '/onboarding/team';
  return '/onboarding';
}

/**
 * Default navigation after login / OAuth when onboarding is still incomplete.
 * Respects an explicit `redirect` query from the login URL when safe.
 * Completed users never return to onboarding — even if login URL still has
 * `?redirect=/onboarding/team` from an earlier session.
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
  const safeRedirect = parseSafeRedirect(redirectFromQuery);
  const onboardingCompleted = Boolean(
    (profile as { onboarding_completed?: boolean } | null | undefined)?.onboarding_completed,
  );

  if (profileMustChangePassword(profile)) {
    return requiredPasswordChangeHref(redirectFromQuery);
  }

  if (isSalesRepRole(effectiveRole)) {
    if (safeRedirect && !isOnboardingPath(safeRedirect)) {
      return safeRedirect;
    }
    return defaultHomeForRole;
  }

  if (!user || user.is_anonymous) {
    return safeRedirect ?? defaultHomeForRole;
  }

  if (onboardingCompleted) {
    if (safeRedirect && !isOnboardingPath(safeRedirect)) {
      return safeRedirect;
    }
    return defaultHomeForRole;
  }

  const resumeEntry = resolveIncompleteOnboardingEntryHref(profile, user);

  if (safeRedirect) {
    if (isOnboardingPathPicker(safeRedirect) && resumeEntry !== '/onboarding') {
      return resumeEntry;
    }
    return safeRedirect;
  }

  return resumeEntry;
}
