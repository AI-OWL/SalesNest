/**
 * Conflicted RAG fields never reach the complete-team payload.
 * Run: npx tsx src/features/onboarding/simplifiedTeamOnboardingSubmit.test.ts
 */

import assert from 'node:assert/strict';
import type { RagAutofillField, RagAutofillMap } from './rag/onboardingRagApi';
import { buildSimplifiedTeamPayload, fieldText } from './simplifiedTeamOnboardingSubmit';

function field(key: string, value: string, autofill: RagAutofillField['autofill']): RagAutofillField {
  const [step_key, question_key] = key.split('.');
  return { field_key: key, step_key, question_key, group: step_key, value, confidence: 0.99, autofill, sources: [] };
}

// Even if a conflicted field somehow carried a value, it is treated as empty.
const fields: Record<string, RagAutofillField> = {
  'products.pricing_model': field('products.pricing_model', '$99/mo', 'conflict'),
  'products.one_line_pitch': field('products.one_line_pitch', 'We sell widgets', 'auto_apply'),
};
assert.equal(fieldText(fields, 'products.pricing_model'), '');
assert.equal(fieldText(fields, 'products.one_line_pitch'), 'We sell widgets');

const ragMap: RagAutofillMap = { session_id: 's', status: 'completed', fields };
const payload = buildSimplifiedTeamPayload({
  store: {
    organizationName: 'Acme',
    industry: '',
    whatSelling: '',
    teamSize: 5,
    teamCompanyWebsite: '',
    teamExtraNotes: '',
  },
  sectionFiles: {},
  sectionNotes: {},
  ragMap,
});
const wys = (payload as Record<string, unknown>).what_you_sell_block as Record<string, unknown>;
assert.equal(wys.one_line_pitch, 'We sell widgets');
assert.equal('pricing_model' in wys, false);

console.log('simplifiedTeamOnboardingSubmit tests passed');
