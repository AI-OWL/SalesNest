/**
 * Run: npx tsx src/features/hatch-learning/sequentialAccess.test.ts
 */

import assert from 'node:assert/strict'
import { getLearnerOutlineLessonAccess } from './sequentialAccess'

const lessons = [{ id: 'intro' }, { id: 'read-1' }, { id: 'read-2' }, { id: 'quiz' }]

function access(
  lessonId: string,
  lessonIndex: number,
  opts: {
    currentBlockId?: string
    completedBlockIds?: Set<string>
    flowIndex?: number
  } = {},
) {
  return getLearnerOutlineLessonAccess({
    lessonId,
    lessonIndex,
    lessons,
    completedBlockIds: opts.completedBlockIds ?? new Set(),
    currentBlockId: opts.currentBlockId,
    flowIndex: opts.flowIndex,
    apiBlocksCompleted: 0,
    moduleUnlocked: true,
  })
}

assert.equal(access('intro', 0, { currentBlockId: 'read-1' }), 'completed')
assert.equal(access('read-1', 1, { currentBlockId: 'read-1' }), 'current')
assert.equal(access('read-2', 2, { currentBlockId: 'read-1' }), 'locked')

assert.equal(access('intro', 0, { currentBlockId: 'intro', flowIndex: 1 }), 'current')
assert.equal(access('read-1', 1, { currentBlockId: 'intro', flowIndex: 1 }), 'locked')

assert.equal(
  access('intro', 0, { completedBlockIds: new Set(['intro']) }),
  'completed',
)
assert.equal(
  access('read-1', 1, { completedBlockIds: new Set(['intro']) }),
  'current',
)

console.log('sequentialAccess.test.ts: ok')
