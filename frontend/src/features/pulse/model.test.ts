import assert from 'node:assert/strict';
import { flockCopy } from '../../lib/wording/flock';
import { pulseAge } from './model';

assert.equal(flockCopy.briefIndustryEmpty, 'Industry notes are not on file yet.');
assert.equal(flockCopy.briefCompanyEmpty, 'Store notes are not on file yet.');
assert.equal(flockCopy.searchPlaceholder, 'Search the floor');

const now = Date.parse('2026-10-05T16:00:00Z');
assert.equal(pulseAge('2026-10-05T14:00:00Z', now), '2h ago');
assert.equal(pulseAge('2026-10-05T15:30:00Z', now), '30m ago');

console.log('pulse model ok');
