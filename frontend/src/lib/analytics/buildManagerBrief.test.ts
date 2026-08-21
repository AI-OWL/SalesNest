/**
 * Manager standup brief — traffic lights and morning queue.
 * Run: npx tsx src/lib/analytics/buildManagerBrief.test.ts
 */

import assert from 'node:assert/strict';
import type { HatchRepProgressRow } from '../../features/hatch-admin/api';
import { buildManagerBrief } from './buildManagerBrief';

function rep(
  partial: Partial<HatchRepProgressRow> & Pick<HatchRepProgressRow, 'user_id'>,
): HatchRepProgressRow {
  return {
    full_name: 'Rep',
    email: 'r@x.com',
    enrollment_status: 'active',
    enrolled_at: new Date().toISOString(),
    completed_modules: 0,
    total_modules: 4,
    progress_percent: 0,
    ...partial,
  };
}

const lowScore = buildManagerBrief(
  [
    rep({
      user_id: 'p1',
      full_name: 'Priya',
      avg_score: 41,
      last_active_at: new Date().toISOString(),
      progress_percent: 80,
      completed_modules: 3,
    }),
  ],
  [],
);

assert.equal(lowScore.tiles.find((t) => t.id === 'at_risk')?.value, '1');
assert.equal(lowScore.morningQueue[0]?.name, 'Priya');
assert.equal(lowScore.tiles.find((t) => t.id === 'live_score')?.value, '41');
assert.equal(lowScore.tiles.find((t) => t.id === 'live_score')?.tone, 'red');

const ready = buildManagerBrief(
  [
    rep({
      user_id: 'a',
      enrollment_status: 'graduated',
      graduated_at: new Date().toISOString(),
    }),
    rep({ user_id: 'b', enrollment_status: 'active' }),
  ],
  [],
);

assert.equal(ready.tiles.find((t) => t.id === 'ready')?.value, '1 / 2');
assert.equal(lowScore.morningQueue[0]?.priority, 'talk');
assert.ok(lowScore.headline.includes('Priya'));
assert.equal(lowScore.snapshot.length, 4);

console.log('buildManagerBrief.test.ts ok');
