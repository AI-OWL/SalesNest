/**
 * Deal Feed view helpers and floor copy.
 * Run: npx tsx src/features/deal-feed/model.test.ts
 */

import assert from 'node:assert/strict';
import { flockCopy } from '../../lib/wording/flock';
import { dropStatusLine, floorHandle, floorInitials, floorName, floorProfileLine, groupReplies } from './model';

const banned = [
  /\btraining\b/i,
  /\bmodule\b/i,
  /\bscore\b/i,
  /performance review/i,
  /\bfollow\b/i,
  /\bcomment\b/i,
  /\bpoints\b/i,
  /\bforum\b/i,
  /\bachievement\b/i,
  /\bbadge\b/i,
  /\bposts?\b/i,
];

function walk(value: unknown, found: string[]) {
  if (typeof value === 'string') found.push(value);
  else if (typeof value === 'function') {
    found.push(value('Mike', 'Tough Save'));
    found.push(String(value(25, 'Closed Deal')));
    found.push(String(value(12)));
  } else if (value && typeof value === 'object') {
    for (const nested of Object.values(value)) walk(nested, found);
  }
}

const strings: string[] = [];
walk(flockCopy, strings);
const blob = strings.join('\n');

for (const pattern of banned) {
  assert.equal(pattern.test(blob), false, pattern.source);
}

assert.match(blob, /Deal Feed/);
assert.match(blob, /Drop a win/);
assert.match(blob, /My Drops/);
assert.match(blob, /Search the floor/);
assert.match(blob, /Remove Drop/);
assert.match(blob, /Track Mike/);
assert.equal(flockCopy.reactions.fire, 'Fire');
assert.equal(flockCopy.reactions.clutch, 'Clutch');
assert.equal(flockCopy.reactions.learned, 'Learned');
assert.equal(flockCopy.reactions.like, 'Like');
assert.equal(flockCopy.followingTab, 'Following');
assert.equal(flockCopy.savedTab, 'Saved');
assert.equal(flockCopy.profileTab, 'Profile');
assert.equal(flockCopy.empty.includes('—'), false);
assert.equal(flockCopy.empty.includes(' - '), false);
assert.equal(flockCopy.placeholder, "What's happening?");

const grouped = groupReplies([
  { id: 'a', parent_comment_id: null },
  { id: 'b', parent_comment_id: 'a' },
  { id: 'c', parent_comment_id: 'missing' },
]);
assert.deepEqual(
  grouped.roots.map((row) => row.id),
  ['a', 'c'],
);
assert.deepEqual(grouped.children.get('a')?.map((row) => row.id), ['b']);
assert.equal(floorName('Mike Chen'), 'Mike');
assert.equal(floorHandle('Mike Chen'), '@mike');
assert.equal(floorInitials('Mike Chen'), 'MC');
assert.equal(floorInitials('Mary Ann Smith'), 'MS');
assert.equal(floorProfileLine('Floor manager', 1240), 'Floor manager · 1,240 XP');
assert.equal(floorProfileLine('', 0), 'Sales rep · 0 XP');
assert.equal(dropStatusLine('approved', 'hold', 'kept'), null);
assert.equal(dropStatusLine('pending', 'hold', 'kept'), 'hold');

console.log('deal feed model tests passed');
