import { isFirstTimeCompanyDnaOnboardingUser } from '@/lib/firstTimeCompanyDnaOnboarding';
import { getTeamOnboardingDraft, shouldOfferTeamResume } from '@/lib/teamOnboardingPersistence';
import {
  profileMustChangePassword,
  requiredPasswordChangeHref,
} from '@/lib/auth/mustChangePassword';
import { profileNeedsDnaReview, teamDnaReviewHref } from '@/lib/auth/dnaReviewPending';
import { isInviteAcceptPath } from '@/lib/auth/inviteAuth';
import {
  shouldSkipAdminTeamOnboarding,
  repNeedsWorkspaceIntegrationsOnboarding,
  REP_WORKSPACE_INTEGRATIONS_PATH,
} from '@/lib/repWorkspaceIntegrationsOnboarding';
import { resolveRepInvitePostAuthHref } from '@/lib/resolveRepInvitePostAuthHref';

type MinimalUser = { is_anonymous?: boolean; email?: string | null } | null;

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
  role?: string | null,
): string {
  if (shouldSkipAdminTeamOnboarding(profile, role)) {
    return resolveRepInvitePostAuthHref({
      profile,
      role,
      redirectFromQuery: null,
      defaultHomeForRole: '/home',
    });
  }

  if (profileNeedsDnaReview(profile)) {
    const orgId = (profile as { organization_id?: string } | null | undefined)?.organization_id;
    return teamDnaReviewHref(orgId);
  }

  if (isFirstTimeCompanyDnaOnboardingUser(profile as { email?: string | null } | null, user)) {
    return '/onboarding/team';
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

  if (shouldSkipAdminTeamOnboarding(profile, effectiveRole)) {
    return resolveRepInvitePostAuthHref({
      profile,
      role: effectiveRole,
      redirectFromQuery,
      defaultHomeForRole,
    });
  }

  // Invite acceptance must win over incomplete admin onboarding (email link + login redirect).
  if (safeRedirect && isInviteAcceptPath(safeRedirect)) {
    return safeRedirect;
  }

  if (!user || user.is_anonymous) {
    return safeRedirect ?? defaultHomeForRole;
  }

  if (profileNeedsDnaReview(profile)) {
    const orgId = (profile as { organization_id?: string } | null | undefined)?.organization_id;
    return teamDnaReviewHref(orgId);
  }

  const od = profile as {
    onboarding_completed?: boolean;
    onboarding_path?: string;
    onboarding_data?: { dna_review_pending?: boolean } | null;
  } | null;

  if (!onboardingCompleted && od?.onboarding_path === 'team') {
    if (safeRedirect && !isOnboardingPath(safeRedirect)) {
      return safeRedirect;
    }
    return '/onboarding/team';
  }

  if (onboardingCompleted) {
    if (safeRedirect && !isOnboardingPath(safeRedirect)) {
      return safeRedirect;
    }
    return defaultHomeForRole;
  }

  const resumeEntry = resolveIncompleteOnboardingEntryHref(profile, user, role);

  if (safeRedirect) {
    if (isOnboardingPathPicker(safeRedirect) && resumeEntry !== '/onboarding') {
      return resumeEntry;
    }
    return safeRedirect;
  }

  return resumeEntry;
}
