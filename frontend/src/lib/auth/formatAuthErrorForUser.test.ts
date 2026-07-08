/**
 * Auth error copy regression tests.
 * Run: npx tsx src/lib/auth/formatAuthErrorForUser.test.ts
 */

import assert from 'node:assert/strict';
import { formatAuthErrorForUser } from './formatAuthErrorForUser';

assert.equal(
  formatAuthErrorForUser({ message: 'Email or Password is invalid' }),
  'Email or password is incorrect. Please try again.',
);

assert.equal(
  formatAuthErrorForUser({ message: 'Invalid login credentials' }),
  'Email or password is incorrect. Please try again.',
);

assert.equal(
  formatAuthErrorForUser({ message: 'Password should be at least 8 characters' }),
  'Could not update your password. Please try again.',
);

console.log('formatAuthErrorForUser.test.ts: all assertions passed');
