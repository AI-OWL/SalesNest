/**
 * Practice desk view rules.
 * Run: npx tsx src/features/practice-desk/model.test.ts
 */

import assert from 'node:assert/strict';
import type { DeskSession, Library } from './api';
import {
  NOT_VERIFIED,
  completionLabel,
  composerPayload,
  displayValue,
  inFolder,
  optimisticRename,
  recents,
  relativeTime,
  removeSession,
  sourceLabel,
  upsertSession,
} from './model';

function session(id: string, extra: Partial<DeskSession> = {}): DeskSession {
  return {
    id,
    title: `Session ${id}`,
    title_source: 'auto',
    domain_type: 'real_estate_listing',
    status: 'draft',
    status_pill: 'Draft',
    status_detail: null,
    folder_id: null,
    linked_domain_entity_id: null,
    owner_id: 'me',
    owner_name: null,
    is_owner: true,
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    archived_at: null,
    ...extra,
  };
}

assert.deepEqual(composerPayload('https://www.zillow.com/x', null, 'any'), {
  input_type: 'url',
  raw_input: 'https://www.zillow.com/x',
  hinted_field_group: undefined,
});
assert.equal(composerPayload('look at https://redfin.com/h/1 seller says new roof', null, 'any')?.input_type, 'url');
assert.equal(composerPayload('3 bed ranch, $410k, motivated seller', null, 'property')?.input_type, 'text');
assert.equal(composerPayload('3 bed ranch', null, 'property')?.hinted_field_group, 'property');
assert.equal(composerPayload('', 'file-1', 'any')?.input_type, 'file_ref');
assert.equal(composerPayload('   ', null, 'any'), null);

const library: Library = {
  sessions: [
    session('a', { updated_at: '2026-10-02T00:00:00Z' }),
    session('b', { folder_id: 'f1' }),
    session('c', { updated_at: '2026-10-03T00:00:00Z' }),
  ],
  shared: [session('s', { is_owner: false })],
  folders: [{ id: 'f1', name: 'Oak St', created_at: '2026-10-01T00:00:00Z' }],
};
assert.deepEqual(recents(library).map((row) => row.id), ['c', 'a']);
assert.deepEqual(inFolder(library, 'f1').map((row) => row.id), ['b']);

const renamed = optimisticRename(library, 'a', '  My prep  ');
assert.ok(renamed);
assert.equal(renamed.next.sessions.find((row) => row.id === 'a')?.title, 'My prep');
assert.equal(renamed.next.sessions.find((row) => row.id === 'a')?.title_source, 'user');
assert.equal(renamed.previous.sessions.find((row) => row.id === 'a')?.title, 'Session a');
assert.equal(optimisticRename(library, 'a', '   '), null);

assert.equal(removeSession(library, 'a').sessions.length, 2);
assert.equal(upsertSession(library, session('z')).sessions[0].id, 'z');
assert.equal(upsertSession(library, session('a', { title: 'x' })).sessions.length, 3);

assert.equal(displayValue(null), NOT_VERIFIED);
assert.equal(displayValue('  '), NOT_VERIFIED);
assert.equal(displayValue('1998', 'not_verified'), NOT_VERIFIED);
assert.equal(displayValue('$410,000', 'agent_note'), '$410,000');
assert.equal(sourceLabel('mls_feed', null), 'MLS feed');
assert.equal(sourceLabel('agent_upload', 'flyer.pdf · p.2'), 'flyer.pdf · p.2');
assert.equal(sourceLabel('not_verified', 'x'), NOT_VERIFIED);

const now = new Date('2026-10-06T12:00:00Z');
assert.equal(relativeTime('2026-10-06T11:59:30Z', now), 'just now');
assert.equal(relativeTime('2026-10-06T11:45:00Z', now), '15 min ago');
assert.equal(relativeTime(null, now), 'never');

assert.equal(completionLabel('completed', 82), 'Completed (82)');
assert.equal(completionLabel('in_progress', null), 'In progress');
assert.equal(completionLabel('not_started', null), 'Not started');

console.log('practice-desk model tests passed');
