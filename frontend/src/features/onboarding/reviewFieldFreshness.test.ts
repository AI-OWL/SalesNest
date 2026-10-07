/**
 * Review-row freshness and unreadable-file merging.
 * Run: npx tsx src/features/onboarding/reviewFieldFreshness.test.ts
 */

import assert from 'node:assert/strict';
import type { RagCompanyHealth, RagUnreadableFile } from './rag/onboardingRagApi';
import { mergeUnreadableFiles } from './rag/unreadableFiles';
import { FRESHNESS_LABEL, reviewFieldFreshness } from './reviewFieldFreshness';

const health: RagCompanyHealth = {
  fields_evaluated: 3,
  freshness_pct: 33,
  confidence_avg: 80,
  freshness_counts: { fresh: 1, unknown_age: 1, likely_stale: 1 },
  fields: {
    'products.pricing_model': { freshness: 'fresh', confidence: 0.9, topic: 'pricing' },
    'products.deal_economics': { freshness: 'likely_stale', confidence: 0.8, topic: 'pricing' },
    'icp.pain_points': { freshness: 'unknown_age', confidence: 0.7, topic: 'general' },
  },
};

// Worst state wins across the extracted fields behind one row.
assert.equal(
  reviewFieldFreshness(['products.pricing_model', 'products.deal_economics'], health),
  'likely_stale',
);
assert.equal(reviewFieldFreshness(['products.pricing_model'], health), 'fresh');
assert.equal(reviewFieldFreshness(['icp.pain_points'], health), 'unknown_age');

// A manual flag outranks everything, including a computed "fresh".
assert.equal(
  reviewFieldFreshness(['products.pricing_model', 'x.flagged'], {
    ...health,
    fields: {
      ...health.fields,
      'x.flagged': { freshness: 'manually_flagged', confidence: 1, topic: 'company' },
    },
  }),
  'manually_flagged',
);

// No extraction behind the row, or no health block at all: no tag rather than a guess.
assert.equal(reviewFieldFreshness(['company_setup.organization_name'], health), null);
assert.equal(reviewFieldFreshness([], health), null);
assert.equal(reviewFieldFreshness(['products.pricing_model'], null), null);

assert.equal(FRESHNESS_LABEL.unknown_age, 'Confirm this is current');
assert.equal(FRESHNESS_LABEL.likely_stale, 'This may be outdated');

const pptx: RagUnreadableFile = {
  filename: 'deck.pptx',
  status: 'unreadable_environment',
  reason: 'needs reader',
};
const scan: RagUnreadableFile = { filename: 'scan.pdf', status: 'read_failed', reason: 'no text' };

assert.deepEqual(mergeUnreadableFiles([], [pptx]), [pptx]);
assert.deepEqual(mergeUnreadableFiles([pptx], undefined), [pptx]);
assert.deepEqual(mergeUnreadableFiles([pptx], [scan]), [pptx, scan]);
// Same file reported again (upload-time, then job status) is not double counted.
const updated = { ...pptx, reason: 'updated' };
assert.deepEqual(mergeUnreadableFiles([pptx, scan], [updated]), [updated, scan]);

console.log('reviewFieldFreshness tests passed');
