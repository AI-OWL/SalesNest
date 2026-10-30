/**
 * Rep analytics card copy.
 * Run: npx tsx src/features/analytics/rep/repKpiPanels.test.ts
 */

import assert from 'node:assert/strict';
import { buildRepAnalyticsCards, scoreBands, weekdaySegments } from './repKpiPanels';

const cards = buildRepAnalyticsCards({
  repId: 'rep-1',
  repName: 'Alex Rivera',
  calls: 4,
  priorCalls: 1,
  avgScore: 62,
  priorAvgScore: 70,
  minutes: 48,
  minutesLabel: '48m',
  minutesDeltaLabel: '+12m vs prior range',
  minutesDelta: 12,
  rank: 3,
  isAllTime: false,
  daysSincePractice: 2,
  skills: [
    { label: 'Closing', score: 48 },
    { label: 'Empathy', score: 80 },
  ],
  volume: [
    { label: 'Mon', value: 1 },
    { label: 'Tue', value: 3 },
  ],
  scores: [
    { label: '#1', value: 60 },
    { label: '#2', value: 64 },
  ],
});

assert.equal(cards.length, 4);
const calls = cards.find((card) => card.id === 'calls');
assert.ok(calls);
assert.equal(calls?.label, 'Calls practiced');
assert.ok(calls?.panel.people.some((person) => person.name === 'Alex'));
assert.equal(calls?.panel.actions[0]?.label, 'Prep my next call');
assert.ok(calls?.panel.bottleneck?.includes('Closing'));
assert.ok(calls?.panel.impact?.includes('Alex'));
assert.ok(calls?.panel.outlook.some((point) => point.label.startsWith('+')));

const score = cards.find((card) => card.id === 'score');
assert.ok(score?.panel.headline.includes('62/100'));
assert.ok(score?.panel.impact?.includes('under 75'));

const bands = scoreBands([40, 55, 72, 90, 91]);
assert.deepEqual(
  bands.map((band) => band.count),
  [1, 1, 1, 2],
);

const days = weekdaySegments([
  { timeMs: Date.UTC(2026, 9, 5, 15), score: 80 },
  { timeMs: Date.UTC(2026, 9, 5, 18), score: 60 },
]);
assert.equal(days.find((day) => day.label === 'Mon')?.count, 2);

console.log('repKpiPanels.test.ts ok');
