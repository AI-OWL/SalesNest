/** Run: npx tsx src/components/overview/overviewRange.test.ts */
import assert from 'node:assert/strict';
import { customRangeError, presetRange, type RangePreset } from './overviewRange';

const at = (p: RangePreset) => {
  const r = presetRange(p, new Date(2027, 0, 1, 9));
  return `${r.start}/${r.end}`;
};
assert.equal(at('today'), '2027-01-01/2027-01-01');
assert.equal(at('yesterday'), '2026-12-31/2026-12-31');
assert.equal(at('week'), '2026-12-26/2027-01-01');
assert.equal(at('month'), '2027-01-01/2027-01-01');
assert.equal(at('lastMonth'), '2026-12-01/2026-12-31');
assert.equal(at('sixMonths'), '2026-07-02/2027-01-01');
assert.equal(customRangeError('2026-01-01', '2026-12-31'), null);
assert.ok(customRangeError('2026-02-01', '2026-01-01'));
assert.ok(customRangeError('2025-01-01', '2026-06-01'));
console.log('overviewRange ok');
