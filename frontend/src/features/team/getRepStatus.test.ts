/**
 * Rep status decision regression tests.
 * Run: npx tsx src/features/team/getRepStatus.test.ts
 */

import assert from 'node:assert/strict'
import {
  TEAM_COACHING_SCORE_THRESHOLD,
  TEAM_INACTIVE_DAYS,
  getRepStatus,
  managerActionForStatus,
  REP_STATUS_MANAGER_ACTIONS,
  type RepStatus,
} from './getRepStatus.ts'

const NOW = new Date('2026-07-28T12:00:00.000Z')

function daysAgo(days: number): string {
  const d = new Date(NOW)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString()
}

assert.equal(
  getRepStatus({
    sessionCount: 73,
    averageScore: 19,
    lastActiveAt: daysAgo(3),
    enrolledAt: daysAgo(60),
    now: NOW,
  }).status,
  'needs_coaching',
  'high sessions + low score → Needs coaching (not Inactive)',
)

assert.equal(
  getRepStatus({
    sessionCount: 0,
    averageScore: null,
    lastActiveAt: null,
    enrolledAt: daysAgo(3),
    now: NOW,
  }).status,
  'getting_started',
  'zero sessions within grace ≠ Needs coaching',
)

assert.equal(
  getRepStatus({
    sessionCount: 0,
    averageScore: null,
    lastActiveAt: null,
    enrolledAt: daysAgo(10),
    now: NOW,
  }).status,
  'not_started',
)

assert.equal(
  getRepStatus({
    sessionCount: 12,
    averageScore: 75,
    lastActiveAt: daysAgo(TEAM_INACTIVE_DAYS + 1),
    enrolledAt: daysAgo(90),
    now: NOW,
  }).status,
  'inactive',
)

assert.equal(
  getRepStatus({
    sessionCount: 12,
    averageScore: TEAM_COACHING_SCORE_THRESHOLD,
    lastActiveAt: daysAgo(2),
    enrolledAt: daysAgo(40),
    now: NOW,
  }).status,
  'on_track',
)

assert.equal(
  getRepStatus({
    sessionCount: 20,
    averageScore: 88,
    lastActiveAt: daysAgo(1),
    enrolledAt: daysAgo(100),
    enrollmentStatus: 'graduated',
    now: NOW,
  }).status,
  'certified',
)

assert.equal(
  getRepStatus({
    sessionCount: 0,
    averageScore: null,
    lastActiveAt: null,
    enrolledAt: daysAgo(5),
    dueDate: daysAgo(1),
    now: NOW,
  }).status,
  'overdue',
)

assert.notEqual(
  getRepStatus({
    sessionCount: 0,
    averageScore: null,
    lastActiveAt: null,
    enrolledAt: daysAgo(5),
    now: NOW,
  }).status,
  'overdue',
  'Overdue must not fire without a due date',
)

const ALL_STATUSES = Object.keys(REP_STATUS_MANAGER_ACTIONS) as RepStatus[]
for (const status of ALL_STATUSES) {
  assert.ok(
    managerActionForStatus(status).length > 0,
    `manager action copy required for ${status}`,
  )
}
assert.equal(managerActionForStatus('needs_coaching'), 'Review sessions and coach skill gap')
assert.equal(managerActionForStatus('getting_started'), 'Encourage first practice')

console.log('getRepStatus.test.ts: all assertions passed')
