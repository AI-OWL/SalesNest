/**
 * Run: npx tsx src/features/analytics/rep/repVoiceDeliveryCoaching.test.ts
 */
import assert from 'node:assert/strict';
import type { CallProfileData } from './RepVoiceAnalytics';
import { generalizeBuyerNames, nextStepFromCallAnalysis } from './repVoiceDeliveryCoaching';

function session(
  partial: Partial<CallProfileData['sessions'][number]>,
): CallProfileData['sessions'][number] {
  return {
    id: '1',
    title: 'Call',
    completed_at: '2026-01-01',
    duration_seconds: 60,
    overall_score: 40,
    dimensions: { tonality: 22, pacing: 40, objection_handling: 30, talk_listen_ratio: 40 },
    has_audio: true,
    wpm: 140,
    filler_count: 2,
    scores: {},
    strengths: [],
    improvements: [],
    next_steps: [],
    better_lines: [],
    ...partial,
  };
}

assert.equal(
  generalizeBuyerNames('Pause and give Michael time to answer.'),
  'Pause and give the buyer time to answer.',
);

const profile: CallProfileData = {
  calls_analyzed: 2,
  dimensions: { tonality: 22, pacing: 40, objection_handling: 30, talk_listen_ratio: 40 },
  voice: {
    sessions_with_audio: 2,
    avg_wpm: 140,
    avg_filler_count: 2,
    scores: {},
    top_strengths: [],
    top_improvements: [],
  },
  sessions: [
    session({
      improvements: ['Smile while you talk and soften your tone at the end of sentences.'],
      next_steps: ['Run a live practice call with the Hatch voice bot and focus on tone.'],
      better_lines: ['Pause and give Michael time to answer after the first line.'],
    }),
    session({
      id: '2',
      improvements: ['Smile while you talk and soften your tone at the end of sentences.'],
      next_steps: ['Run a second live practice with the Hatch voice bot.'],
    }),
  ],
};

const out = nextStepFromCallAnalysis(profile, 'tonality');
assert.match(out.headline.toLowerCase(), /smile/);
assert.doesNotMatch(out.headline.toLowerCase(), /run a/);
assert.doesNotMatch(out.intro.toLowerCase(), /average/);
assert.doesNotMatch(out.intro.toLowerCase(), /run a/);
assert.doesNotMatch(out.example.text.toLowerCase(), /michael/);

console.log('repVoiceDeliveryCoaching.test.ts ok');
