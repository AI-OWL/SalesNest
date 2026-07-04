/** Rep workspace tools onboarding — required after accepting a team invite. */

export const REP_WORKSPACE_INTEGRATIONS_PATH = '/onboarding/workspace-integrations'

export function isSalesRepRole(role: string | null | undefined): boolean {
  const r = (role ?? '').toLowerCase()
  return r === 'salesrep' || r === 'rep'
}

/** Invited reps skip admin team DNA onboarding (`/onboarding/team`) but not workspace connect. */
export function shouldSkipAdminTeamOnboarding(
  profile: unknown,
  role?: string | null,
  options?: { inviteRole?: string | null },
): boolean {
  const profileRole = (profile as { role?: string | null } | null | undefined)?.role
  return (
    isSalesRepRole(role) ||
    isSalesRepRole(profileRole) ||
    isSalesRepRole(options?.inviteRole)
  )
}

/** @deprecated Use shouldSkipAdminTeamOnboarding — kept for call sites during migration. */
export function shouldSkipProductOnboarding(
  profile: unknown,
  role?: string | null,
  options?: { inviteRole?: string | null },
): boolean {
  return shouldSkipAdminTeamOnboarding(profile, role, options)
}

export function repWorkspaceIntegrationsCompleted(profile: unknown): boolean {
  if (!profile || typeof profile !== 'object') return false
  const od = (profile as { onboarding_data?: Record<string, unknown> | null }).onboarding_data
  if (!od || typeof od !== 'object' || Array.isArray(od)) return false
  return od.rep_workspace_integrations_completed === true
}

/** Sales reps must connect (or skip) workspace tools before the dashboard. */
export function repNeedsWorkspaceIntegrationsOnboarding(
  profile: unknown,
  role?: string | null,
): boolean {
  if (!shouldSkipAdminTeamOnboarding(profile, role)) return false
  return !repWorkspaceIntegrationsCompleted(profile)
}

export function repOnboardingAllowedPath(pathname: string): boolean {
  if (pathname.startsWith('/auth/')) return true
  if (pathname.startsWith('/invite/')) return true
  if (pathname.startsWith(REP_WORKSPACE_INTEGRATIONS_PATH)) return true
  if (pathname.startsWith('/settings/integrations/callback')) return true
  return false
}
