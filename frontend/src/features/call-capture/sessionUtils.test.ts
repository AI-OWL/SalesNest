/** Run: npx tsx src/features/call-capture/sessionUtils.test.ts */
import assert from 'node:assert/strict'
import { noHyphens } from '@/lib/utils'
import type { UnifiedSession } from './sessionsApi'
import { callCoachingScore, callDurationLabel, callIssue } from './sessionUtils'

const base = {
  id: '1',
  sales_rep_id: 'r',
  channel: 'video',
  state: 'PENDING_REP_REVIEW',
  raw_transcript: [],
  corrected_transcript: [],
  transcript_corrections: [],
  tactical_corrections: [],
  started_at: '2026-06-23T17:00:00Z',
  ended_at: '2026-07-04T21:24:00Z',
} as UnifiedSession

const missed = { ...base, ai_analysis: { headline: 'Call not captured', overall_score: 0, capture_failure: 'timeout_exceeded_waiting_room' } }
assert.equal(callIssue(missed)?.kind, 'missed')
assert.match(callIssue(missed)!.short, /waiting room/)
assert.equal(callCoachingScore(missed), null)
assert.equal(callDurationLabel(missed), null)
assert.equal(callIssue({ ...base, ai_analysis: { overall_score: 0, capture_failure: null } })?.kind, 'missed')
assert.equal(callIssue({ ...base, ai_analysis: { summary: 'No transcript captured.' } })?.canRetry, true)
assert.equal(callIssue({ ...base, state: 'LIVE' }), null)

const line = [{ speaker: 'rep', text: 'Hi', start_ms: 0, end_ms: 20 * 60_000 }]
const scored = { ...base, corrected_transcript: line, ai_analysis: { summary: 'Good call', overall_score: 75 } }
assert.equal(callIssue(scored), null)
assert.equal(callCoachingScore(scored), 75)
assert.equal(callCoachingScore({ ...scored, manager_score: 90 }), 90)
assert.equal(callDurationLabel(scored), '20 min')
assert.equal(callIssue({ ...scored, ai_analysis: { summary: 'Too short', overall_score: 0 } })?.kind, 'unscored')

assert.equal(noHyphens('Schedule a follow-up — soon'), 'Schedule a follow up, soon')
assert.equal(noHyphens('Budget $20,000-$25,000'), 'Budget $20,000 to $25,000')
assert.equal(noHyphens('See https://a.co/x-y on 2026-06-23'), 'See https://a.co/x-y on 2026-06-23')
console.log('ok')
