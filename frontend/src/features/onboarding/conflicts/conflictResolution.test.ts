/**
 * Conflict card copy, review-row mapping, and value merging.
 * Run: npx tsx src/features/onboarding/conflicts/conflictResolution.test.ts
 */

import assert from 'node:assert/strict';
import type { CompanyInfoConflict } from '../../../lib/api/companyInformation';
import type { RagAutofillField } from '../rag/onboardingRagApi';
import { ragFieldMayAutofill } from '../rag/onboardingRagApi';
import { DNA_REVIEW_FIELD_DEFS, initialDnaReviewValues } from '../teamDnaReviewFields';
import {
  candidateSourceLine,
  conflictPrompt,
  mergeResolvedValueIntoRow,
  openConflictCount,
  resolvedConflictPatch,
  reviewFieldForRagKey,
} from './conflictResolution';

const conflict: CompanyInfoConflict = {
  id: 'c1',
  field_key: 'products.pricing_model',
  field_label: 'Pricing',
  status: 'unresolved',
  candidates: [
    { value: '$99/mo', sources: [{ filename: 'pricing-deck.pdf', page: 3 }] },
    { value: '$129/mo', sources: [{ filename: 'one-pager.pdf', page: 1 }] },
  ],
};

assert.equal(
  conflictPrompt(conflict),
  'Your pricing-deck.pdf says “$99/mo”, your one-pager.pdf says “$129/mo” — which is current?',
);
assert.equal(candidateSourceLine(conflict.candidates[0]), 'pricing-deck.pdf, p.3');
assert.equal(candidateSourceLine({ value: 'x', sources: [] }), 'source not recorded');

const long = 'x'.repeat(200);
assert.ok(
  conflictPrompt({ ...conflict, candidates: [{ value: long, sources: [] }, conflict.candidates[1]] }).includes('…'),
);
assert.equal(
  conflictPrompt({ ...conflict, candidates: [conflict.candidates[0]] }),
  'Pricing: which value is current?',
);

// The pricing row combines several extracted fields; each maps back to it.
assert.equal(reviewFieldForRagKey(DNA_REVIEW_FIELD_DEFS, 'products.pricing_model')?.id, 'pricing_context');
assert.equal(reviewFieldForRagKey(DNA_REVIEW_FIELD_DEFS, 'sales_process.acv_deal_size')?.id, 'pricing_context');
assert.equal(reviewFieldForRagKey(DNA_REVIEW_FIELD_DEFS, 'sales_team.team_structure'), null);

// A resolution never wipes the rest of a combined row.
assert.equal(mergeResolvedValueIntoRow('', 'Pricing', '$99/mo'), '$99/mo');
assert.equal(
  mergeResolvedValueIntoRow('Annual contracts, net 30', 'Pricing', '$99/mo'),
  'Annual contracts, net 30\n\nPricing: $99/mo',
);
assert.equal(mergeResolvedValueIntoRow('Plans from $99/mo', 'Pricing', '$99/MO'), 'Plans from $99/mo');
assert.equal(mergeResolvedValueIntoRow('Existing', 'Pricing', '   '), 'Existing');

assert.equal(
  openConflictCount([{ status: 'unresolved' }, { status: 'deferred' }, { status: 'resolved' }, { status: 'unresolved' }]),
  2,
);

// The shared patch builder (review step and admin page) targets the mapped row only.
const blank = initialDnaReviewValues(null, {});
const resolved = resolvedConflictPatch(
  DNA_REVIEW_FIELD_DEFS,
  { ...blank, pricing_context: 'Annual contracts', company_name: 'Acme' },
  conflict,
  '$129/mo',
);
assert.ok(resolved);
assert.equal(resolved.rowId, 'pricing_context');
assert.equal(resolved.nextRow, 'Annual contracts\n\nPricing: $129/mo');
assert.ok(Object.keys(resolved.patch).length > 0, 'a changed row produces a Company DNA patch');
assert.ok(!JSON.stringify(resolved.patch).includes('Acme'), 'untouched rows are not re-sent');
const unchanged = resolvedConflictPatch(
  DNA_REVIEW_FIELD_DEFS,
  { ...blank, pricing_context: 'From $129/mo' },
  conflict,
  '$129/mo',
);
assert.deepEqual(unchanged?.patch, {}, 'value already present: nothing to save');
assert.equal(
  resolvedConflictPatch(DNA_REVIEW_FIELD_DEFS, blank, { ...conflict, field_key: 'sales_team.team_structure' }, 'x'),
  null,
);

// Only auto_apply / suggest may fill a field without a human choosing.
const base: Omit<RagAutofillField, 'autofill'> = {
  field_key: 'products.pricing_model',
  step_key: 'products',
  question_key: 'pricing_model',
  group: 'products',
  value: '',
  confidence: 0.99,
  sources: [],
};
assert.equal(ragFieldMayAutofill({ ...base, autofill: 'conflict' }), false);
assert.equal(ragFieldMayAutofill({ ...base, autofill: 'skip' }), false);
assert.equal(ragFieldMayAutofill({ ...base, autofill: 'auto_apply' }), true);
assert.equal(ragFieldMayAutofill({ ...base, autofill: 'suggest' }), true);

console.log('conflictResolution tests passed');
