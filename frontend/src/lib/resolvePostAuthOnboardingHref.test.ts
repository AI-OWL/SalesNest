/**
 * Sales reps must never be sent into admin/team onboarding after auth.
 * Run: npx tsx src/lib/resolvePostAuthOnboardingHref.test.ts
 */

import assert from 'node:assert/strict'
import { resolvePostAuthOnboardingHref } from './resolvePostAuthOnboardingHref'

const repProfile = {
  role: 'salesrep',
  onboarding_completed: false,
  onboarding_path: 'team',
  organization_id: 'org-1',
}

const adminProfile = {
  role: 'admin',
  onboarding_completed: false,
  onboarding_path: 'team',
  organization_id: 'org-1',
}

const user = { email: 'user@example.com', is_anonymous: false }

assert.equal(
  resolvePostAuthOnboardingHref({
    redirectFromQuery: '/onboarding/team',
    profile: repProfile,
    user,
    defaultHomeForRole: '/home',
    role: 'salesrep',
  }),
  '/home',
  'sales reps skip team onboarding after login',
)

assert.equal(
  resolvePostAuthOnboardingHref({
    redirectFromQuery: null,
    profile: adminProfile,
    user,
    defaultHomeForRole: '/workspace',
    role: 'admin',
  }),
  '/onboarding/team',
  'admins still enter team onboarding when incomplete',
)

assert.equal(
  resolvePostAuthOnboardingHref({
    redirectFromQuery: '/workspace',
    profile: adminProfile,
    user,
    defaultHomeForRole: '/workspace',
    role: 'admin',
  }),
  '/onboarding/team',
  'incomplete admins cannot use login redirect to skip onboarding',
)

console.log('resolvePostAuthOnboardingHref.test.ts: ok')
