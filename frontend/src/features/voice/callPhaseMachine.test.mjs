import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

// Transpile callPhaseMachine.ts on the fly using repo's TypeScript compiler (zero extra deps).
const srcPath = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  'callPhaseMachine.ts',
);
const source = fs.readFileSync(srcPath, 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const modUrl = `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`;
const { createInitialCallLifecycle, transitionCallLifecycle } = await import(modUrl);

test('ringing starts immediately on Start Call and stops only when BOTH room connected and agent ready', () => {
  let s = createInitialCallLifecycle(true);
  assert.equal(s.phase, 'idle');
  assert.equal(s.ringtoneActive, false);

  // Click Start Call -> connecting + ringtone immediately playing
  s = transitionCallLifecycle(s, { type: 'start_call', ringtoneEnabled: true });
  assert.equal(s.phase, 'connecting');
  assert.equal(s.ringtoneActive, true);
  assert.equal(s.ambientActive, false);

  // Token fetched -> ringing
  s = transitionCallLifecycle(s, { type: 'token_fetched' });
  assert.equal(s.phase, 'ringing');
  assert.equal(s.ringtoneActive, true);

  // Room connected alone MUST keep ringing until agent_ready or remote audio arrives
  s = transitionCallLifecycle(s, { type: 'room_connected' });
  assert.equal(s.phase, 'ringing');
  assert.equal(s.ringtoneActive, true);
  assert.equal(s.ambientActive, false);

  // Agent ready arrives -> transitions to connected, stops ringtone, starts ambient bed
  s = transitionCallLifecycle(s, { type: 'agent_ready' });
  assert.equal(s.phase, 'connected');
  assert.equal(s.ringtoneActive, false);
  assert.equal(s.ambientActive, true);
});

test('ringing respects ringtoneEnabled=false and cancels cleanly without late revival', () => {
  let s = createInitialCallLifecycle(false);
  s = transitionCallLifecycle(s, { type: 'start_call', ringtoneEnabled: false });
  assert.equal(s.ringtoneActive, false);

  s = transitionCallLifecycle(s, { type: 'token_fetched' });
  assert.equal(s.phase, 'ringing');
  assert.equal(s.ringtoneActive, false);

  // Cancel Call during ringing -> stops cleanly
  s = transitionCallLifecycle(s, { type: 'cancel' });
  assert.equal(s.phase, 'ended');
  assert.equal(s.ringtoneActive, false);
  assert.equal(s.ambientActive, false);

  // Late room_connected / agent_ready events MUST NOT revive a cancelled call
  s = transitionCallLifecycle(s, { type: 'room_connected' });
  s = transitionCallLifecycle(s, { type: 'agent_ready' });
  assert.equal(s.phase, 'ended');
  assert.equal(s.ringtoneActive, false);
  assert.equal(s.ambientActive, false);
});
