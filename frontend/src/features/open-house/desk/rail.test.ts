/**
 * Session rail rules.
 * Run: npx tsx src/features/open-house/desk/rail.test.ts
 */

import assert from 'node:assert/strict';
import {
  addChatFiles,
  addPracticeRun,
  appendTurn,
  applyResearch,
  practiceBrief,
  practicePending,
  practiceResultFrom,
  setPracticeResult,
  createFolderWithChat,
  deleteChats,
  moveChat,
  moveChats,
  organizeTurn,
  removeChatFile,
  renameChat,
  setPinned,
  suggestTitle,
  togglePin,
  type DeskState,
} from './model';
import {
  chatStatus,
  clampRailWidth,
  dateGroupLabel,
  demoDesk,
  groupByDate,
  mostRecentFolderId,
  railMaxWidth,
  railSections,
  selectRange,
  toDeskFile,
} from './rail';

const now = new Date(2026, 9, 7, 12, 0, 0);
const daysAgo = (n: number, hour = 9) => new Date(2026, 9, 7 - n, hour, 0, 0).toISOString();

assert.equal(dateGroupLabel(daysAgo(0, 1), now), 'Today');
assert.equal(dateGroupLabel(daysAgo(1, 23), now), 'Yesterday');
assert.equal(dateGroupLabel(daysAgo(6), now), 'Previous 7 days');
assert.equal(dateGroupLabel(daysAgo(20), now), 'Previous 30 days');
assert.equal(dateGroupLabel(new Date(2026, 6, 3).toISOString(), now), 'July');
assert.equal(dateGroupLabel(new Date(2025, 11, 3).toISOString(), now), 'December 2025');
assert.equal(dateGroupLabel('not a date', now), 'Older');

const desk = demoDesk(now);
const sections = railSections(desk);
const everyId = [
  ...sections.pinned,
  ...sections.folders.flatMap((entry) => entry.chats),
  ...sections.recents,
].map((chat) => chat.id);
assert.equal(everyId.length, desk.chats.length, 'every chat shows exactly once');
assert.equal(new Set(everyId).size, everyId.length);
assert.deepEqual(sections.pinned.map((chat) => chat.id), ['demo-2']);
assert.ok(!sections.recents.some((chat) => chat.id === 'demo-2'), 'pinned chats leave Recents');
assert.ok(!sections.recents.some((chat) => chat.folderId), 'filed chats leave Recents');
assert.equal(sections.folders.find((entry) => entry.folder.id === 'demo-folder-empty')?.chats.length, 0);

const groups = groupByDate(sections.recents, now).map((group) => group.label);
assert.deepEqual(groups.slice(0, 3), ['Today', 'Yesterday', 'Previous 7 days']);
assert.equal(new Set(groups).size, groups.length, 'each label appears once');

assert.equal(mostRecentFolderId(sections.folders), 'demo-folder-oak');
assert.equal(mostRecentFolderId([]), null);

const draft = desk.chats.find((chat) => chat.id === 'demo-9')!;
assert.equal(chatStatus(draft, now), 'draft');
assert.equal(chatStatus(desk.chats.find((chat) => chat.id === 'demo-1')!, now), 'active');
assert.equal(chatStatus(desk.chats.find((chat) => chat.id === 'demo-6')!, now), 'stale');
assert.equal(chatStatus(desk.chats.find((chat) => chat.id === 'demo-8')!, now), 'historical');

let state: DeskState = togglePin(desk, 'demo-3');
assert.ok(railSections(state).pinned.some((chat) => chat.id === 'demo-3'));
state = togglePin(state, 'demo-3');
assert.ok(railSections(state).recents.some((chat) => chat.id === 'demo-3'));

state = moveChat(desk, 'demo-2', 'demo-folder-q4');
assert.equal(railSections(state).pinned.length, 0, 'moving a pinned chat unpins it');
assert.ok(railSections(state).folders.find((entry) => entry.folder.id === 'demo-folder-q4')?.chats.some((c) => c.id === 'demo-2'));

const created = createFolderWithChat(desk, 'New folder', 'demo-5');
assert.ok(created.folderId);
assert.equal(created.state.chats.find((chat) => chat.id === 'demo-5')?.folderId, created.folderId);
assert.equal(createFolderWithChat(desk, '   ', 'demo-5').folderId, null);

assert.equal(renameChat(desk, 'demo-1', '  Better name ').chats.find((c) => c.id === 'demo-1')?.title, 'Better name');
assert.equal(renameChat(desk, 'demo-1', '   '), desk);

assert.equal(clampRailWidth(100, 1600), 260);
assert.equal(clampRailWidth(5000, 1600), 640);
assert.equal(clampRailWidth(5000, 800), railMaxWidth(800));
assert.equal(clampRailWidth(Number.NaN, 1600), 320);

const order = ['a', 'b', 'c', 'd'];
assert.deepEqual(selectRange(order, 'b', 'd'), ['b', 'c', 'd']);
assert.deepEqual(selectRange(order, 'd', 'a'), ['a', 'b', 'c', 'd']);
assert.deepEqual(selectRange(order, null, 'c'), ['c']);
assert.deepEqual(selectRange(order, 'a', 'zz'), []);

const bulk = deleteChats(desk, ['demo-1', 'demo-3']);
assert.equal(bulk.chats.length, desk.chats.length - 2);
assert.equal(bulk.activeChatId, null, 'deleting the open chat clears it');
assert.ok(moveChats(desk, ['demo-3', 'demo-5'], 'demo-folder-q4').chats.filter((c) => c.folderId === 'demo-folder-q4').length >= 3);
assert.equal(railSections(setPinned(desk, ['demo-3', 'demo-5'], true)).pinned.length, 3);

const file = toDeskFile({ id: 'f1', file_name: 'flyer.pdf', chars: 900, chunks: 3, status: 'keyword_only' });
assert.equal(file.searchable, false);
let withFile = addChatFiles(desk, 'demo-1', [file]);
assert.equal(withFile.chats.find((c) => c.id === 'demo-1')?.files?.length, 1);
withFile = removeChatFile(withFile, 'demo-1', 'f1');
assert.equal(withFile.chats.find((c) => c.id === 'demo-1')?.files?.length, 0);

const fresh = appendTurn({ folders: [], chats: [], activeChatId: null }, null, organizeTurn('hello', '', 'Auto'), 'draft-id');
assert.equal(fresh.chats[0].id, 'draft-id', 'files uploaded before the first message keep their chat');

assert.equal(suggestTitle('   '), '');
assert.equal(suggestTitle('2019 Honda Civic, 40k miles\nprice: $18,000'), '2019 Honda Civic, 40k miles');
assert.equal(suggestTitle('', 'https://www.zillow.com/homedetails/1'), 'zillow.com');
const named = renameChat(desk, 'demo-9', 'My pitch');
assert.equal(named.chats.find((c) => c.id === 'demo-9')?.titleLocked, true);
const afterTurn = appendTurn(named, 'demo-9', organizeTurn('Something else', '', 'Auto'));
assert.equal(afterTurn.chats.find((c) => c.id === 'demo-9')?.title, 'My pitch', 'a renamed chat keeps its name');

const researched = applyResearch(organizeTurn('412 Oak St', '', 'Auto'), {
  title: '412 Oak St',
  pulls: [
    { kind: 'you', label: 'Your note', status: 'ready', detail: '' },
    { kind: 'model', label: 'Model brief', status: 'ready', detail: '' },
  ],
  pros: [{ point: 'Walk to the park', source: 'web', site: 'homes.example' }, { point: 'Great for kids' }],
  cons: [{ point: 'Original kitchen', source: 'bogus', how_to_handle: 'Share estimates' }],
  insights: [{ category: 'Schools', title: 'Maple Ridge', detail: 'Short walk' }],
  audiences: [{ segment: 'Remote workers', why: 'Spare room' }, { segment: 'Retirees', why: 'One level' }],
  outreach: { opener: 'Hi there', discovery_questions: ['What matters most?', ''], call_flow: [] },
  objections: [{ question: 'Is the price fair?', answer: 'Listed at the stated price.', why: 'Overpaying' }],
  sources: [{ url: 'https://homes.example/1', host: 'homes.example' }],
  ai_status: 'ready',
});
assert.deepEqual(researched.pulls?.map((p) => p.kind), ['you'], 'the model brief chip is gone');
assert.deepEqual(researched.pros?.map((p) => p.point), ['Walk to the park'], 'protected-trait pros are dropped');
assert.equal(researched.cons?.[0].source, 'ai');
assert.equal(researched.cons?.[0].howToHandle, 'Share estimates');
assert.deepEqual(researched.audiences?.map((a) => a.segment), ['Remote workers']);
assert.deepEqual(researched.outreach?.discoveryQuestions, ['What matters most?']);
assert.equal(researched.objections?.[0].why, 'Overpaying');
assert.equal(applyResearch(organizeTurn('x', '', 'Auto'), { outreach: { opener: '' } }).outreach, undefined);

const brief = practiceBrief({ ...researched, title: 'T'.repeat(500) }, 'c'.repeat(80), 'Is the price fair?');
assert.equal(brief.title.length, 200);
assert.equal(brief.chat_id.length, 64);
assert.equal(brief.focus, 'Is the price fair?');
assert.ok(brief.facts.every((fact) => fact.value !== 'Not verified'), 'unverified facts never reach the practice persona');

let withRun = addPracticeRun(desk, 'demo-1', { sessionId: 's1', turnId: 't1', focus: '', title: 'x', startedAt: 'now' });
withRun = addPracticeRun(withRun, 'demo-1', { sessionId: 's1', turnId: 't1', focus: 'again', title: 'x', startedAt: 'now' });
const runsOnChat = withRun.chats.find((c) => c.id === 'demo-1')?.practice ?? [];
assert.equal(runsOnChat.length, 1, 'restarting the same session does not duplicate it');
assert.ok(practicePending(runsOnChat[0]));
const scored = setPracticeResult(
  withRun,
  's1',
  practiceResultFrom({ status: 'ready', overall_score: 82, results_path: '/training/s1/results' }),
);
const scoredRun = scored.chats.find((c) => c.id === 'demo-1')?.practice?.[0];
assert.equal(scoredRun?.result?.overallScore, 82);
assert.equal(practicePending(scoredRun!), false);

console.log('practice desk rail rules ok');
