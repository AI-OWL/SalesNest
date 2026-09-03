/**
 * Run: npx tsx src/lib/curriculum/expandedVisibleLessons.test.ts
 */

import assert from 'node:assert/strict'
import {
  buildExpandedVisibleLessons,
  resolveExpandedLessonId,
} from './expandedVisibleLessons'
import { buildVisibleLessons } from './visibleLessons'

const plain = buildExpandedVisibleLessons([
  {
    id: 'intro-1',
    block_type: 'intro',
    order_index: 0,
    title: 'Welcome',
    content: { title: 'Welcome', body: 'Hi' },
  },
  {
    id: 'read-1',
    block_type: 'read',
    order_index: 1,
    title: 'Short teach',
    content: {
      title: 'Short teach',
      sections: [{ heading: 'One idea', body: 'Keep it brief for a single page.' }],
    },
  },
  {
    id: 'quiz-1',
    block_type: 'quiz',
    order_index: 2,
    title: 'Check',
    content: { question: 'Q?', options: ['A', 'B'], correctIndex: 0 },
  },
])

assert.equal(plain.length, 3, 'plain modules stay 1:1 with DB blocks')
assert.deepEqual(
  plain.map((l) => l.id),
  ['intro-1', 'read-1', 'quiz-1'],
)

const withExamples = buildExpandedVisibleLessons([
  {
    id: 'intro-2',
    block_type: 'intro',
    order_index: 0,
    title: 'Overview',
    content: { title: 'Overview', body: 'Start' },
  },
  {
    id: 'learn-2',
    block_type: 'read',
    order_index: 1,
    title: 'Reviewing core features',
    content: {
      title: 'Reviewing core features',
      sections: [
        {
          heading: 'What buyers care about',
          body: 'SalesNest helps reps stay sharp in buyer conversations with clear talk tracks and practice.',
        },
      ],
      good_example: 'Here is how we help teams close with confidence.',
      bad_example: 'We are basically like every other CRM.',
    },
  },
  {
    id: 'quiz-2',
    block_type: 'quiz',
    order_index: 2,
    title: 'USP quiz',
    content: { question: 'USP?', options: ['A', 'B'], correctIndex: 0 },
  },
])

assert.ok(
  withExamples.length > buildVisibleLessons([
    { id: 'intro-2', block_type: 'intro', order_index: 0 },
    { id: 'learn-2', block_type: 'read', order_index: 1 },
    { id: 'quiz-2', block_type: 'quiz', order_index: 2 },
  ]).length,
  'example-bearing Learn expands past raw DB count',
)

const kinds = withExamples.map((l) => l.block_type)
assert.ok(kinds.some((k) => k === 'read_example' || k.includes('example')), 'includes Example row')
assert.equal(withExamples[withExamples.length - 1]?.id, 'quiz-2', 'quiz still follows expanded Learn')

const firstLearnPart = withExamples.find((l) => l.parentBlockId === 'learn-2')
assert.ok(firstLearnPart, 'expanded parts keep parentBlockId')
assert.equal(
  resolveExpandedLessonId(withExamples, 'learn-2'),
  firstLearnPart!.id,
  'parent DB id resolves to first expanded part',
)

console.log('expandedVisibleLessons.test.ts: ok', {
  plain: plain.length,
  withExamples: withExamples.map((l) => `${l.block_type}:${l.title ?? l.id}`),
})
