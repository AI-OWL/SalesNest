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

// Skill leak: 2 scored categories must not invent a duplicate "typical" row.
const twoSkills = buildManagerBrief(
  [
    rep({
      user_id: 's1',
      full_name: 'Sam',
      avg_score: 70,
      last_active_at: new Date().toISOString(),
    }),
  ],
  [
    {
      module_id: 'm1',
      module_title: 'Company Information',
      user_id: 's1',
      rep_name: 'Sam',
      score: 80,
      status: 'passed',
      format: 'milestone',
      order_index: 0,
    },
    {
      module_id: 'm2',
      module_title: 'Objection Handling',
      user_id: 's1',
      rep_name: 'Sam',
      score: 53,
      status: 'passed',
      format: 'live_sim',
      order_index: 1,
    },
  ] as Parameters<typeof buildManagerBrief>[1],
);

assert.ok(twoSkills.skillLeak);
assert.equal(twoSkills.skillLeak!.ok, null);
assert.equal(twoSkills.skillLeak!.strongest.name, 'Closing');
assert.equal(twoSkills.skillLeak!.weakest.name, 'Objections');
assert.notEqual(twoSkills.skillLeak!.strongest.name, twoSkills.skillLeak!.ok?.name ?? '');

const oneSkill = buildManagerBrief(
  [rep({ user_id: 's2', full_name: 'Alex', avg_score: 75, last_active_at: new Date().toISOString() })],
  [
    {
      module_id: 'm1',
      module_title: 'Company Information',
      user_id: 's2',
      rep_name: 'Alex',
      score: 80,
      status: 'passed',
      format: 'milestone',
      order_index: 0,
    },
  ] as Parameters<typeof buildManagerBrief>[1],
);
assert.ok(oneSkill.skillLeak);
assert.equal(oneSkill.skillLeak!.ok, null);
assert.equal(oneSkill.skillLeak!.strongest.name, oneSkill.skillLeak!.weakest.name);
assert.ok(oneSkill.skillLeak!.sentence.includes('Only scored skill'));

console.log('buildManagerBrief.test.ts ok');

