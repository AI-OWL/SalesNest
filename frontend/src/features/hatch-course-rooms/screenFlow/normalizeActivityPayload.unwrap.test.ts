/**
 * Unwrap regression tests for single-key activity payloads.
 * Run: npx tsx src/features/hatch-course-rooms/screenFlow/normalizeActivityPayload.unwrap.test.ts
 */

import assert from 'node:assert/strict';
import {
  activityPayloadHasContent,
  normalizeActivityPayload,
} from './normalizeActivityPayload';

const BLOCK_TYPE = 'activity_pitch_judge';

function makePitches(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    text: `Pitch ${i + 1}`,
    tag: 'Value-led',
    verdict: 'Strong',
    feedback: 'Good outcome framing.',
    isStrong: true,
  }));
}

function runUnwrapViaNormalize(raw: Record<string, unknown>) {
  return normalizeActivityPayload(BLOCK_TYPE, raw);
}

// 1. Single-key payload: { pitches: [...] } must survive unwrap unchanged (pitches intact).
{
  const raw = { pitches: makePitches(5) };
  const result = runUnwrapViaNormalize(raw);
  assert.equal(Array.isArray(result.pitches), true);
  assert.equal((result.pitches as unknown[]).length, 5);
  assert.equal((result.pitches as { text: string }[])[0].text, 'Pitch 1');
  assert.equal(activityPayloadHasContent(BLOCK_TYPE, result), true);
}

// 2. Nested block-type key: legitimate unwrap target.
{
  const inner = { pitches: makePitches(5) };
  const raw = { [BLOCK_TYPE]: inner };
  const result = runUnwrapViaNormalize(raw);
  assert.equal(Array.isArray(result.pitches), true);
  assert.equal((result.pitches as unknown[]).length, 5);
  assert.equal(activityPayloadHasContent(BLOCK_TYPE, result), true);
}

// 3. Two top-level keys: nesting branch must not trigger; extra field preserved.
{
  const raw = { pitches: [] as unknown[], extra: 'field' };
  const result = runUnwrapViaNormalize(raw);
  assert.deepEqual(result.pitches, []);
  assert.equal(result.extra, 'field');
}

console.log('normalizeActivityPayload unwrap tests passed');

{
  const nested = {
    title: 'So What',
    payload: {
      featurePrompt: 'Name a feature.',
      soWhatPrompts: ['Op', 'Strat', 'Core'],
    },
  };
  const result = normalizeActivityPayload('activity_so_what', nested);
  assert.equal(result.featurePrompt, 'Name a feature.');
  assert.deepEqual(result.soWhatPrompts, ['Op', 'Strat', 'Core']);
  assert.equal(activityPayloadHasContent('activity_so_what', result), true);
}

{
  const raw = {
    prompt: 'Type a feature.',
    prompts: [{ text: 'So what for the buyer?' }, { question: 'So what if they skip it?' }],
  };
  const result = normalizeActivityPayload('activity_so_what', raw);
  assert.equal(result.featurePrompt, 'Type a feature.');
  assert.equal((result.soWhatPrompts as string[])[0], 'So what for the buyer?');
  assert.equal((result.soWhatPrompts as string[]).length, 3);
}
