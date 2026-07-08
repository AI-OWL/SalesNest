/**
 * Invite password-change flag resolution.
 * Run: npx tsx src/lib/auth/mustChangePassword.test.ts
 */

import assert from 'node:assert/strict';
import {
  mergeInviteMustChangePasswordIntoProfile,
  profileMustChangePassword,
  userMustChangePassword,
} from './mustChangePassword';

const staleMetaUser = {
  user_metadata: { must_change_password: true },
};

// Active invite: DB onboarding flag requires a password change.
assert.equal(
  userMustChangePassword(
    { must_change_password: true, onboarding_data: { must_change_password: true } },
    staleMetaUser,
  ),
  true,
);

// After password change: API cleared DB; stale Supabase metadata must not block login.
assert.equal(
  userMustChangePassword({ must_change_password: false, onboarding_data: null }, staleMetaUser),
  false,
);

assert.equal(
  userMustChangePassword({ onboarding_data: null }, staleMetaUser),
  false,
);

assert.deepEqual(
  mergeInviteMustChangePasswordIntoProfile({ onboarding_data: null }, staleMetaUser),
  { onboarding_data: null },
);

// Supabase fallback row without computed must_change_password should still honor DB flag.
assert.equal(
  userMustChangePassword({ onboarding_data: { must_change_password: true } }, staleMetaUser),
  true,
);

assert.equal(profileMustChangePassword({ onboarding_data: { must_change_password: true } }), true);
assert.equal(profileMustChangePassword({ onboarding_data: null }), false);

console.log('mustChangePassword.test.ts: all assertions passed');
