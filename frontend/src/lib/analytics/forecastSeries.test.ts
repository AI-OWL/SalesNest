/**
 * Pace projection for analytics charts.
 * Run: npx tsx src/lib/analytics/forecastSeries.test.ts
 */

import assert from 'node:assert/strict';
import { projectSeries } from './forecastSeries';

const rising = projectSeries([10, 20, 30, 40], { horizon: 2, window: 4 });
assert.equal(rising.filter((point) => point.actual != null).length, 4);
assert.equal(rising.filter((point) => point.label.startsWith('+')).length, 2);
const lastForecast = rising[rising.length - 1]?.forecast ?? 0;
assert.ok(lastForecast > 40, `expected the pace to continue up, got ${lastForecast}`);

const flat = projectSeries([50, 50, 50, 50], { horizon: 2 });
const flatForecast = flat[flat.length - 1]?.forecast ?? -1;
assert.ok(Math.abs(flatForecast - 50) < 1, `flat series should stay near 50, got ${flatForecast}`);

const clamped = projectSeries([90, 95, 99], { horizon: 3, clamp: [0, 100] });
for (const point of clamped) {
  for (const value of [point.actual, point.forecast, point.low, point.high]) {
    if (value == null) continue;
    assert.ok(value >= 0 && value <= 100, `clamped value ${value}`);
  }
}

const thin = projectSeries([12], { horizon: 3 });
assert.equal(thin.length, 1);
assert.equal(thin[0]?.forecast, null);

console.log('forecastSeries.test.ts ok');
