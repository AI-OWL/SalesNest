/**
 * Each account keeps its own desk on a shared browser.
 * Run: npx tsx src/features/open-house/desk/storage.test.ts
 */

import assert from 'node:assert/strict';
import { appendTurn, emptyDesk, organizeTurn } from './model';
import { deskKey, loadDesk, mergeDesks, saveDesk } from './storage';

const store = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
};

const alice = 'user-alice';
const bob = 'user-bob';

const aliceDesk = appendTurn(emptyDesk(), null, organizeTurn('412 Oak St, 3 bed ranch', '', 'Auto'), 'chat-a');
saveDesk(alice, aliceDesk);

assert.equal(loadDesk(alice).desk.chats.length, 1, 'owner sees their chat');
assert.equal(loadDesk(bob).desk.chats.length, 0, 'another account sees nothing');
assert.notEqual(deskKey(alice), deskKey(bob));

saveDesk(bob, emptyDesk());
assert.equal(loadDesk(alice).desk.chats.length, 1, "saving one account never overwrites another's");

store.set('sn-practice-desk-v1', JSON.stringify(aliceDesk));
assert.equal(loadDesk(bob).desk.chats.length, 0, 'the old shared desk is not handed to whoever signs in next');
assert.equal(store.has('sn-practice-desk-v1'), false, 'the old shared desk is removed');

saveDesk('', aliceDesk);
assert.equal(loadDesk('').desk.chats.length, 0, 'nothing is stored or read without a signed-in account');

saveDesk(alice, aliceDesk, true);
assert.equal(loadDesk(alice).synced, true, 'a desk the server already has is marked synced');

const bobDesk = appendTurn(emptyDesk(), null, organizeTurn('Pricing pushback', '', 'Auto'), 'chat-b');
const merged = mergeDesks(aliceDesk, bobDesk);
assert.deepEqual(
  merged.chats.map((chat) => chat.id).sort(),
  ['chat-a', 'chat-b'],
  'chats only this browser has are kept when the server copy loads',
);

console.log('practice desk storage tests passed');
