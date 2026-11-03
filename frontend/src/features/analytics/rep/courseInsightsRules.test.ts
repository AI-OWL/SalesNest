/**
 * Run: npx tsx src/features/analytics/rep/courseInsightsRules.test.ts
 */
import assert from 'node:assert/strict';
import {
  coachSentence,
  displayScore,
  formatClock,
  latestCallCaption,
  modulesShortAtTarget,
  practiceGaps,
  slowerAheadLabel,
  vsMedianCopy,
} from './courseInsightsRules';

assert.equal(displayScore(null), '—');
assert.equal(displayScore(undefined), '—');
assert.equal(displayScore(0), '0');
assert.equal(displayScore(81), '81');
assert.equal(formatClock(0), '0m');
assert.equal(formatClock(3660), '1h 1m');

assert.equal(
  slowerAheadLabel(3600, 1800),
  '30 min slower than the average learner',
);
assert.equal(slowerAheadLabel(600, 1800), '20 min ahead of the average learner');
assert.equal(slowerAheadLabel(100, null), null);
assert.equal(vsMedianCopy(2, 3), 'Behind the median');
assert.equal(vsMedianCopy(5, 3), 'Ahead of the median');
assert.equal(vsMedianCopy(3, 3), 'At the team median');

const sentence = coachSentence({
  readingShare: 80,
  weakVoice: { title: 'Discovery', score: 62 },
  daysActive: 4,
  daysInRange: 14,
});
assert.match(sentence, /80% of tracked time was reading/);
assert.match(sentence, /Discovery is at 62, below 70/);

const twelveWeekGapCalls = [
  { at: '2026-01-01T00:00:00Z', score: 71, session_id: 'a', module_id: 'm1' },
  { at: '2026-03-26T00:00:00Z', score: 80, session_id: 'b', module_id: 'm1' },
];
const gaps = practiceGaps(twelveWeekGapCalls, [], Date.parse('2026-03-26T00:00:00Z'));
assert.equal(gaps.length, 1);
assert.ok(gaps[0].weeks >= 12, `expected 12-week gap, got ${gaps[0].weeks}`);

assert.equal(
  latestCallCaption(twelveWeekGapCalls),
  'Latest practice call scored 80.',
);

const pace = modulesShortAtTarget({
  modulesDone: 2,
  totalModules: 10,
  done: [
    { at: '2026-01-01T00:00:00Z', count: 1 },
    { at: '2026-01-15T00:00:00Z', count: 2 },
  ],
  targetDate: '2026-02-01',
  asOf: new Date('2026-01-20T00:00:00Z'),
});
assert.ok(pace);
assert.ok(pace.short >= 1, `expected shortfall, got ${pace.short}`);
assert.ok(pace.neededByNow > 2);

console.log('courseInsightsRules.test.ts ok');
