/**
 * Structured quick answers: prompts per topic, word limit, and the ingest payload.
 * Run: npx tsx src/features/onboarding/quickAnswers.test.ts
 */

import assert from 'node:assert/strict';
import {
  QUICK_ANSWER_MAX_WORDS,
  QUICK_ANSWER_PROMPTS,
  TEAM_DOCUMENT_UPLOAD_SECTIONS,
  buildQuickAnswerList,
  hasQuickAnswerOverLimit,
  quickAnswerOverLimit,
  quickAnswerWordCount,
} from './teamDocumentUploadSections';
import { conflictPrompt, sourceLabel } from './conflicts/conflictResolution';

for (const section of TEAM_DOCUMENT_UPLOAD_SECTIONS) {
  const n = QUICK_ANSWER_PROMPTS[section.id].length;
  if (section.id === 'anything-else') assert.equal(n, 0);
  else assert.ok(n >= 2 && n <= 3, `${section.id} has ${n} prompts`);
}
const ids = Object.values(QUICK_ANSWER_PROMPTS).flat().map((p) => p.promptId);
assert.equal(new Set(ids).size, ids.length, 'prompt ids are unique');

assert.equal(quickAnswerWordCount(''), 0);
assert.equal(quickAnswerWordCount('  one  two\nthree '), 3);
assert.equal(quickAnswerOverLimit(Array(QUICK_ANSWER_MAX_WORDS).fill('w').join(' ')), false);
assert.equal(quickAnswerOverLimit(Array(QUICK_ANSWER_MAX_WORDS + 1).fill('w').join(' ')), true);
assert.equal(hasQuickAnswerOverLimit({ a: 'short', b: Array(81).fill('w').join(' ') }), true);
assert.equal(hasQuickAnswerOverLimit({}), false);

// Blank answers are dropped; order follows topics then prompts.
assert.deepEqual(
  buildQuickAnswerList({
    'objections-pushback': ' Security review takes months ',
    'company-one-liner': 'We sell CRM for dealerships',
    'icp-buyer': '   ',
  }),
  [
    { prompt_id: 'company-one-liner', answer: 'We sell CRM for dealerships' },
    { prompt_id: 'objections-pushback', answer: 'Security review takes months' },
  ],
);

// A quick answer is cited as "quick answer", not by its internal filename.
const qa = { filename: 'quick-answer-product-pricing-now.txt', source_type: 'admin_quick_answer' };
assert.equal(sourceLabel(qa), 'quick answer');
assert.equal(
  conflictPrompt({
    field_label: 'Pricing',
    candidates: [
      { value: '$99/mo', sources: [{ filename: 'deck.pdf', page: 2 }] },
      { value: '$129/mo', sources: [qa] },
    ],
  }),
  'Your deck.pdf says “$99/mo”, your quick answer says “$129/mo” — which is current?',
);

console.log('quickAnswers tests passed');
