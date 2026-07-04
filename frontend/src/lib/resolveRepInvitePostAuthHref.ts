import {
  profileMustChangePassword,
  requiredPasswordChangeHref,
} from '@/lib/auth/mustChangePassword'
import { isInviteAcceptPath, REP_APP_HOME } from '@/lib/auth/inviteAuth'
import {
  repNeedsWorkspaceIntegrationsOnboarding,
  REP_WORKSPACE_INTEGRATIONS_PATH,
  shouldSkipAdminTeamOnboarding,
} from '@/lib/repWorkspaceIntegrationsOnboarding'

function parseSafeRedirect(redirectFromQuery: string | null | undefined): string | null {
  const r = typeof redirectFromQuery === 'string' ? redirectFromQuery.trim() : ''
  if (!r.startsWith('/') || r.startsWith('//')) return null
  return r
}

/**
 * Where an invited rep goes after login, password change, or invite accept.
 * Order: password change → workspace integrations → dashboard.
 */
export function resolveRepInvitePostAuthHref(opts: {
  profile: unknown
  role?: string | null
  redirectFromQuery?: string | null | undefined
  defaultHomeForRole?: string
}): string {
  const { profile, role, redirectFromQuery, defaultHomeForRole = REP_APP_HOME } = opts
  const safeRedirect = parseSafeRedirect(redirectFromQuery)

  if (profileMustChangePassword(profile)) {
    return requiredPasswordChangeHref(safeRedirect ?? undefined)
  }

  if (!shouldSkipAdminTeamOnboarding(profile, role)) {
    return safeRedirect ?? defaultHomeForRole
  }

  if (safeRedirect && isInviteAcceptPath(safeRedirect)) {
    return safeRedirect
  }

  if (repNeedsWorkspaceIntegrationsOnboarding(profile, role)) {
    return REP_WORKSPACE_INTEGRATIONS_PATH
  }

  if (safeRedirect) {
    return safeRedirect
  }

  return defaultHomeForRole
}
