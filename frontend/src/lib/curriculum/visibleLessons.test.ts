/**
 * Run: npx tsx src/lib/curriculum/visibleLessons.test.ts
 */

import assert from 'node:assert/strict'
import {
  buildVisibleLessons,
  lessonOutlineTitle,
} from './visibleLessons'

const lessons = buildVisibleLessons([
  { id: 'b', block_type: 'read', order_index: 2 },
  { id: 'v', block_type: 'lesson_video', order_index: 1 },
  { id: 'a', block_type: 'intro', order_index: 0 },
])
assert.deepEqual(
  lessons.map((lesson) => lesson.id),
  ['a', 'b'],
)

assert.equal(
  lessonOutlineTitle({ id: '1', block_type: 'read', title: 'Our Mission and Values' }, 1),
  'Our Mission and Values',
)
assert.equal(lessonOutlineTitle({ id: '2', block_type: 'read' }, 1), 'Lesson 2 · Learn')

console.log('visibleLessons.test.ts: ok')
