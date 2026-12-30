/** Run: npx tsx src/features/team/memberProfile.test.ts */
import assert from 'node:assert/strict';
import { courseProgress, dailyTrend, duration, topScenarios, type ProfileSession } from './memberProfile';

const s = (title: string, at: string, score: number | null, kind: ProfileSession['kind'] = 'roleplay') =>
  ({ title, at, score, kind, objections: [] }) as unknown as ProfileSession;
const rows = [s('A', '2026-12-10T12:00:00', 60), s('B', '2026-12-09T12:00:00', null), s('A', '2026-12-10T13:00:00', 80), s('C', '2026-12-09T12:00:00', 50, 'call')];

assert.deepEqual(topScenarios(rows, 2), [{ title: 'A', count: 2, score: 70 }, { title: 'B', count: 1, score: null }]);
assert.deepEqual(dailyTrend(rows).map((d) => [d.practice, d.call]), [[null, 50], [70, null]]);
assert.deepEqual([0, 35, 600, 3900].map(duration), ['0 min', '35s', '10 min', '1h 5m']);
assert.equal(courseProgress({ id: '1', title: '', status: 'completed', assigned_at: null, due_at: null, completed_at: null, modules: [] }).pct, 100);
console.log('memberProfile ok');
