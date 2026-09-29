/**
 * First-time Company Information onboarding (QA / pilot).
 * When a listed email signs in with incomplete onboarding, they are routed to
 * `/onboarding/team` instead of the generic path picker.
 */
export const FIRST_TIME_COMPANY_DNA_ONBOARDING_EMAILS = [
  'nandini@aiowl.org',
  /** Default account created by `apps/api/scripts/create_dna_onboarding_test_user.py` */
  'dna-onboarding-admin@aiowl.org',
] as const

export function normalizeEmailForGate(email: string | null | undefined): string {
  return (email || '').trim().toLowerCase()
}

export function isFirstTimeCompanyDnaOnboardingEmail(
  email: string | null | undefined,
): boolean {
  const n = normalizeEmailForGate(email)
  if (!n) return false
  return (FIRST_TIME_COMPANY_DNA_ONBOARDING_EMAILS as readonly string[]).includes(n)
}

/** Prefer profile email; fall back to Supabase auth user email (profile row can be empty). */
export function isFirstTimeCompanyDnaOnboardingUser(
  profile: { email?: string | null } | null | undefined,
  user: { email?: string | null } | null | undefined,
): boolean {
  const combined = (profile?.email || user?.email || '').trim()
  return isFirstTimeCompanyDnaOnboardingEmail(combined || undefined)
}
