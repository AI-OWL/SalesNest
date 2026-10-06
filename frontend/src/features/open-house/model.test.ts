/**
 * Open house fact display. Missing values stay visible.
 * Run: npx tsx src/features/open-house/model.test.ts
 */

import assert from 'node:assert/strict';
import { ARCHETYPES, NOT_VERIFIED, displayFactValue } from './api';
import {
  appendTurn,
  createFolder,
  deleteChat,
  deleteFolder,
  emptyDesk,
  moveChat,
  organizeTurn,
} from './desk/model';

assert.equal(displayFactValue(null, 'mls_feed'), NOT_VERIFIED);
assert.equal(displayFactValue('   ', 'mls_feed'), NOT_VERIFIED);
assert.equal(displayFactValue('1998', 'not_verified'), NOT_VERIFIED);
assert.equal(displayFactValue('$410,000', 'mls_feed'), '$410,000');
assert.equal(NOT_VERIFIED, 'Not verified');
assert.equal(ARCHETYPES.length, 13);

const linkOnly = organizeTurn('', 'https://dealer.example/inventory/camry-active-28000', 'Auto');
assert.equal(linkOnly.facts.find((fact) => fact.key === 'availability')?.value, NOT_VERIFIED);
assert.equal(linkOnly.facts.find((fact) => fact.key === 'price')?.value, NOT_VERIFIED);
assert.equal(linkOnly.facts.find((fact) => fact.key === 'source_link')?.value, 'https://dealer.example/inventory/camry-active-28000');
assert.equal(linkOnly.domain, 'General');
assert.ok(!linkOnly.overview.includes('28000'));

const noted = organizeTurn('2024 sedan\nPrice: $28,400\nNeed: a reliable commute', '', 'Automobile');
assert.equal(noted.facts.find((fact) => fact.key === 'price')?.value, '$28,400');
assert.equal(noted.facts.find((fact) => fact.key === 'availability')?.value, NOT_VERIFIED);
assert.equal(noted.domain, 'Automobile');
assert.ok(noted.overview.includes('$28,400'));
assert.ok(!noted.customerNeeds.toLowerCase().includes('kids'));

const protectedNeed = organizeTurn('Need: good for families with kids', '', 'General');
assert.ok(!protectedNeed.customerNeeds.toLowerCase().includes('kids'));

let state = emptyDesk();
state = createFolder(state, 'Lot walkthroughs');
const folderId = state.folders[0].id;
state = appendTurn(state, null, noted);
const chatId = state.chats[0].id;
state = moveChat(state, chatId, folderId);
assert.equal(state.chats[0].folderId, folderId);
state = deleteFolder(state, folderId, false);
assert.equal(state.folders.length, 0);
assert.equal(state.chats[0].folderId, null);
state = moveChat(state, chatId, folderId);
state = createFolder(state, 'Again');
const again = state.folders[0].id;
state = moveChat(state, chatId, again);
state = deleteFolder(state, again, true);
assert.equal(state.chats.length, 0);
state = appendTurn(state, null, linkOnly);
state = deleteChat(state, state.chats[0].id);
assert.equal(state.chats.length, 0);

console.log('open house fact display ok');

assert.equal(displayFactValue(null, 'mls_feed'), NOT_VERIFIED);
assert.equal(displayFactValue('   ', 'mls_feed'), NOT_VERIFIED);
assert.equal(displayFactValue('1998', 'not_verified'), NOT_VERIFIED);
assert.equal(displayFactValue('$410,000', 'mls_feed'), '$410,000');
assert.equal(NOT_VERIFIED, 'Not verified');
assert.equal(ARCHETYPES.length, 13);

console.log('open house fact display ok');
