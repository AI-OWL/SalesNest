/** Sales rep first-login flow: connect personal workspace tools after password change. */

export const REP_WORKSPACE_INTEGRATIONS_PATH = '/onboarding/workspace-integrations'

export function isSalesRepRole(role: string | null | undefined): boolean {
  const r = (role ?? '').toLowerCase()
  return r === 'salesrep' || r === 'rep'
}

export function repWorkspaceIntegrationsCompleted(profile: unknown): boolean {
  if (!profile || typeof profile !== 'object') return false
  const od = (profile as { onboarding_data?: Record<string, unknown> | null }).onboarding_data
  if (!od || typeof od !== 'object' || Array.isArray(od)) return false
  return od.rep_workspace_integrations_completed === true
}

export function repNeedsWorkspaceIntegrationsOnboarding(
  profile: unknown,
  role?: string | null,
): boolean {
  const profileRole = (profile as { role?: string } | null | undefined)?.role
  const effectiveRole = role ?? profileRole
  if (!isSalesRepRole(effectiveRole)) return false
  if (!profile || typeof profile !== 'object') return false
  const p = profile as {
    organization_id?: string | null
    account_type?: string | null
    onboarding_path?: string | null
  }
  if (!p.organization_id) return false
  if (repWorkspaceIntegrationsCompleted(profile)) return false
  const invitedTeamRep =
    p.account_type === 'team' || p.onboarding_path === 'team'
  return invitedTeamRep
}

export function repOnboardingAllowedPath(pathname: string): boolean {
  if (pathname.startsWith('/auth/')) return true
  if (pathname.startsWith(REP_WORKSPACE_INTEGRATIONS_PATH)) return true
  if (pathname.startsWith('/onboarding/personal-setup')) return true
  if (pathname.startsWith('/settings/integrations/callback')) return true
  if (pathname.startsWith('/invite/')) return true
  // Reps can explore core product areas while integrations onboarding is pending.
  if (pathname.startsWith('/home')) return true
  if (pathname.startsWith('/training')) return true
  if (pathname.startsWith('/leaderboard')) return true
  if (pathname.startsWith('/profile')) return true
  if (pathname.startsWith('/hatch/learn')) return true
  return false
}
