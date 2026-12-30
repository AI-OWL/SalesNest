/** Run: npx tsx src/features/team/teamRoster.test.ts */
import assert from 'node:assert/strict';
import { drillFor, matchesFilter, memberInitials, sortRows, teamFilters, timeAgo, type RosterRow } from './teamRoster';

assert.equal(memberInitials('mukesh kumar vancha'), 'MV');
assert.equal(memberInitials('jane.doe'), 'JD');
assert.equal(memberInitials('Cher'), 'C');
assert.equal(memberInitials(''), '?');

const now = Date.parse('2026-12-30T12:00:00Z');
assert.equal(timeAgo('2026-12-30T10:00:00Z', now), '2h ago');
assert.equal(timeAgo('2026-12-29T10:00:00Z', now), 'Yesterday');
assert.equal(timeAgo(null, now), null);

const row = (name: string, rep: object): RosterRow => ({ member: { full_name: name }, rep }) as RosterRow;
const rows = [
  row('Ann', { status: 'ready', practice_score: 90, team: 'bdc' }),
  row('Ben', { status: 'in_onboarding', needs_attention: true, practice_score: 70, call_score: 55 }),
  row('Cy', { status: 'ready', needs_attention: true, urgent: true, missed_objection_type: 'Trade-in' }),
];
assert.deepEqual(sortRows(rows, 'priority').map((r) => r.member.full_name), ['Cy', 'Ben', 'Ann']);
assert.deepEqual(sortRows(rows, 'lowest').map((r) => r.member.full_name), ['Ben', 'Ann', 'Cy']);
assert.equal(rows.filter((r) => matchesFilter(r, 'hatch')).length, 1);
assert.deepEqual(teamFilters(rows), [{ id: 'team:bdc', label: 'Bdc', count: 1 }]);
assert.equal(drillFor(rows[2]!).actionId, 'drill:trade_in');
console.log('teamRoster ok');
