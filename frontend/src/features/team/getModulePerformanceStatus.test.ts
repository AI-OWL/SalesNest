/**
 * Module performance status + sort regression tests (doc P0 examples).
 * Run: npx tsx src/features/team/getModulePerformanceStatus.test.ts
 */

import assert from 'node:assert/strict'
import {
  getModulePerformanceStatus,
  modulePassRatePct,
  MODULE_PERFORMANCE_STATUS_LABELS,
  sortModulePerformanceRows,
  type ModulePerformanceSortable,
} from './getModulePerformanceStatus.ts'

// ── Doc P0 examples ──────────────────────────────────────────────────────────

assert.equal(
  getModulePerformanceStatus({
    assignedCount: 1,
    completedCount: 1,
    passedCount: 1,
    inProgressCount: 0,
    avgScore: 80,
  }),
  'completed',
  '1 of 1 completed, 80% avg, 100% pass → Completed',
)
assert.equal(modulePassRatePct(1, 1), 100)

assert.equal(
  getModulePerformanceStatus({
    assignedCount: 2,
    completedCount: 1,
    passedCount: 0,
    inProgressCount: 0,
    avgScore: 40,
  }),
  'needs_coaching',
  '2 assigned · 1 started, 40% avg, 0% pass → Needs coaching',
)
assert.equal(modulePassRatePct(0, 1), 0)

assert.equal(
  getModulePerformanceStatus({
    assignedCount: 2,
    completedCount: 0,
    passedCount: 0,
    inProgressCount: 0,
    avgScore: null,
  }),
  'not_started',
  '2 assigned · 0 started, no attempts → Not started',
)
assert.equal(
  modulePassRatePct(0, 0),
  null,
  'zero completed attempts → null pass rate (UI shows —, never 0%)',
)
assert.equal(
  MODULE_PERFORMANCE_STATUS_LABELS.not_started,
  'Not started',
)

// Empty attempts must never surface as Behind / Overdue (Overdue not in status set).
const emptyStatus = getModulePerformanceStatus({
  assignedCount: 5,
  completedCount: 0,
  passedCount: 0,
  inProgressCount: 0,
  avgScore: null,
})
assert.equal(emptyStatus, 'not_started')
assert.ok(!('overdue' in MODULE_PERFORMANCE_STATUS_LABELS))
assert.ok(!('behind' in MODULE_PERFORMANCE_STATUS_LABELS))

// ── Sort: training order + needs attention ───────────────────────────────────

const sample: ModulePerformanceSortable[] = [
  { number: '03', status: 'completed', passRate: 100, avgScore: 80 },
  { number: '01', status: 'not_started', passRate: null, avgScore: null },
  { number: '02', status: 'needs_coaching', passRate: 0, avgScore: 40 },
  { number: '04', status: 'on_track', passRate: 90, avgScore: 78 },
  { number: '05', status: 'in_progress', passRate: 50, avgScore: 55 },
]

const byOrder = sortModulePerformanceRows(sample, 'training_order')
assert.deepEqual(
  byOrder.map((r) => r.number),
  ['01', '02', '03', '04', '05'],
  'Training order sorts by module sequence',
)

const byAttention = sortModulePerformanceRows(sample, 'needs_attention')
assert.deepEqual(
  byAttention.map((r) => r.number),
  ['02', '05', '01', '04', '03'],
  'Needs attention: coaching → in progress → not started → on track → completed',
)

console.log('getModulePerformanceStatus.test.ts: all assertions passed')
