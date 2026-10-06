/**
 * Role KPI wording math.
 * Run: npx tsx src/lib/wording/kpiMath.test.ts
 */

import assert from 'node:assert/strict';
import {
  buildReadinessPanel,
  formatLocationScore,
  getDollarImpact,
  getStallBottleneck,
  isGenericAdvice,
  locationRiskRanks,
  peopleFromWorkspace,
  specificRecommendation,
} from './kpiMath';

const people = peopleFromWorkspace({
  reps: [
    {
      user_id: '1',
      full_name: 'Mike Chen',
      email: null,
      progress_percent: 12,
      last_active_at: new Date(Date.now() - 10 * 86_400_000).toISOString(),
    },
    {
      user_id: '2',
      full_name: 'Dana Ortiz',
      email: null,
      progress_percent: 18,
      last_active_at: new Date().toISOString(),
    },
  ],
  heatmap: [
    { user_id: '1', rep_name: 'Mike Chen', module_title: 'Objection Handling', status: 'in_progress', score: 40 },
    { user_id: '2', rep_name: 'Dana Ortiz', module_title: 'Objection Handling', status: 'in_progress', score: 44 },
  ],
});

assert.equal(isGenericAdvice('Look at reps under halfway.'), true);
assert.equal(specificRecommendation('Look at reps under halfway.'), null);
assert.equal(specificRecommendation('Mike (12%), Dana (18%)'), 'Mike (12%), Dana (18%)');

const bottleneck = getStallBottleneck(people);
assert.ok(bottleneck?.includes('Objection Handling'));

assert.equal(getDollarImpact({ dollars: 42000, dealCount: 3 }), null);
assert.ok(getDollarImpact({ dollars: 42000, dealCount: 42 })?.includes('based on 42 deals'));

const panel = buildReadinessPanel({
  audience: 'manager',
  title: 'Team readiness',
  current: 15,
  previous: 22,
  people,
});
assert.ok(panel);
assert.ok(panel?.headline.includes('15%'));
assert.ok(panel?.people.some((person) => person.name === 'Mike'));
assert.equal(panel?.actions.length > 0, true);
assert.ok(panel?.impact);

const empty = buildReadinessPanel({
  audience: 'manager',
  title: 'Team readiness',
  current: 15,
  people: [],
});
assert.equal(empty, null);

const locations = [
  { id: 'a', name: 'Location A', score: 80, trend7d: 2, insufficient: false },
  { id: 'b', name: 'Location C', score: 45, trend7d: -4, insufficient: false },
  { id: 'c', name: 'New location', score: 0, trend7d: 0, insufficient: true },
];
const ranks = locationRiskRanks(locations);
assert.equal(ranks.get('b')?.rank, 1);
assert.equal(ranks.has('c'), false);
assert.match(formatLocationScore(locations[2], ranks), /still gathering data, not yet scored/);
assert.match(formatLocationScore(locations[1], ranks), /45\/100/);
assert.match(formatLocationScore(locations[1], ranks), /flagged this week/);

console.log('kpiMath tests passed');
