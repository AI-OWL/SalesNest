import { userMustChangePassword, requiredPasswordChangeHref } from '@/lib/auth/mustChangePassword'
import { isInviteAcceptPath, REP_APP_HOME } from '@/lib/auth/inviteAuth'
import { shouldSkipAdminTeamOnboarding } from '@/lib/repWorkspaceIntegrationsOnboarding'

function parseSafeRedirect(redirectFromQuery: string | null | undefined): string | null {
  const r = typeof redirectFromQuery === 'string' ? redirectFromQuery.trim() : ''
  if (!r.startsWith('/') || r.startsWith('//')) return null
  return r
}

/**
 * Where an invited rep goes after login, password change, or invite accept.
 * Order: password change → /home (reps skip admin team + workspace onboarding).
 */
export function resolveRepInvitePostAuthHref(opts: {
  profile: unknown
  role?: string | null
  redirectFromQuery?: string | null | undefined
  defaultHomeForRole?: string
  user?: { user_metadata?: Record<string, unknown> | null } | null
}): string {
  const { profile, role, redirectFromQuery, defaultHomeForRole = REP_APP_HOME, user } = opts
  const safeRedirect = parseSafeRedirect(redirectFromQuery)

  if (userMustChangePassword(profile, user)) {
    return requiredPasswordChangeHref(
      shouldSkipAdminTeamOnboarding(profile, role) ? defaultHomeForRole : (safeRedirect ?? undefined),
    )
  }

  if (!shouldSkipAdminTeamOnboarding(profile, role)) {
    return safeRedirect ?? defaultHomeForRole
  }

  if (safeRedirect && isInviteAcceptPath(safeRedirect)) {
    return safeRedirect
  }

  if (safeRedirect && !safeRedirect.startsWith('/onboarding')) {
    return safeRedirect
  }

  return defaultHomeForRole
}
