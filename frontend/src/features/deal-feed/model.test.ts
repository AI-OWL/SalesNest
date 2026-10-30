/**
 * Deal Feed view helpers and floor copy.
 * Run: npx tsx src/features/deal-feed/model.test.ts
 */

import assert from 'node:assert/strict';
import { flockCopy } from '../../lib/wording/flock';
import {
  NEWS_LENSES,
  countNewer,
  happeningTopics,
  trendingTerms,
  shortAge,
  newsAuthor,
  newsHandle,
  newsInitials,
  newsTone,
  newsHost,
  newsHref,
  newsLensHref,
  parseNewsKind,
  parseNewsLens,
  safeNewsUrl,
  showsNewsFallback,
  MAX_DROP_MEDIA,
  MAX_ENTITY_TAGS,
  MAX_VISUAL_DEPTH,
  addEntityTag,
  normalizeEntityTag,
  buildReplyTree,
  capAttachments,
  countReplies,
  flattenReplies,
  nextToggle,
  dropStatusLine,
  floorHandle,
  floorInitials,
  floorName,
  floorProfileLine,
  groupReplies,
  mediaLayout,
  overallProgress,
  pickDefaultDealer,
  sortMedia,
  splitFloorText,
  mentionQueryAt,
  insertMention,
  mentionCandidates,
  hubHref,
  hashtagQuery,
  reportReasonReady,
  parseFloorBlocks,
  parseFloorInline,
  toggleWrap,
  toggleList,
  insertAtSelection,
  inlineSpans,
  formatStateAt,
  toggleInline,
  continueList,
  removeListMarker,
} from './model';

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

assert.equal(mediaLayout(1), 'single');
assert.equal(mediaLayout(2), 'two');
assert.equal(mediaLayout(4), 'grid');
assert.equal(mediaLayout(10), 'strip');
const unordered = [{ order_index: 2 }, { order_index: 0 }, { order_index: 1 }];
assert.deepEqual(sortMedia(unordered).map((item) => item.order_index), [0, 1, 2]);
assert.deepEqual(unordered.map((item) => item.order_index), [2, 0, 1], 'sortMedia must not reorder props in place');

const dealers = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
assert.equal(pickDefaultDealer([{ id: 'only' }], 'gone'), 'only');
assert.equal(pickDefaultDealer(dealers, 'b'), 'b');
assert.equal(pickDefaultDealer(dealers, 'removed-since'), '');
assert.equal(pickDefaultDealer(dealers, null), '');
assert.equal(pickDefaultDealer([], 'a'), '');

assert.equal(overallProgress([]), 0);
assert.equal(overallProgress([1, 0]), 50);
assert.equal(overallProgress([0.5, 2, -1]), 50);

const capped = capAttachments(Array(8).fill('x'), ['a', 'b', 'c', 'd']);
assert.equal(capped.kept.length, MAX_DROP_MEDIA);
assert.equal(capped.dropped, 2);
assert.equal(capAttachments(Array(10).fill('x'), ['a']).dropped, 1);

type Row = { id: string; parent_comment_id: string | null; is_deleted?: boolean };
const chain: Row[] = [
  { id: 'a', parent_comment_id: null },
  { id: 'b', parent_comment_id: 'a' },
  { id: 'c', parent_comment_id: 'b' },
  { id: 'd', parent_comment_id: 'c' },
  { id: 'gone-leaf', parent_comment_id: 'a', is_deleted: true },
  { id: 'gone-parent', parent_comment_id: null, is_deleted: true },
  { id: 'kept-child', parent_comment_id: 'gone-parent' },
  { id: 'gone-chain', parent_comment_id: null, is_deleted: true },
  { id: 'gone-chain-child', parent_comment_id: 'gone-chain', is_deleted: true },
  { id: 'orphan', parent_comment_id: 'held-for-review' },
];
const tree = buildReplyTree(chain);
assert.deepEqual(
  tree.map((node) => node.reply.id),
  ['a', 'gone-parent', 'orphan'],
);
assert.deepEqual(tree[0].children.map((node) => node.reply.id), ['b']);
assert.deepEqual(tree[1].children.map((node) => node.reply.id), ['kept-child']);
assert.equal(countReplies(tree), 7);
assert.deepEqual(flattenReplies(tree[0].children[0].children).map((row) => row.id), ['c', 'd']);
assert.equal(MAX_VISUAL_DEPTH, 2);
assert.deepEqual(buildReplyTree([{ id: 'self', parent_comment_id: 'self' }]).map((node) => node.reply.id), ['self']);

assert.deepEqual(nextToggle({ active: false, count: 3 }), { active: true, count: 4 });
assert.deepEqual(nextToggle({ active: true, count: 4 }), { active: false, count: 3 });
assert.deepEqual(nextToggle({ active: true, count: 0 }), { active: false, count: 0 });
assert.equal(flockCopy.moreReplies(1), 'Show 1 more Reply');
assert.equal(flockCopy.moreReplies(3), 'Show 3 more Replies');

assert.equal(normalizeEntityTag('  Tata   MOTORS '), 'tata motors');
type Tag = { entity_type: string; entity_id: string };
let tags: Tag[] = [];
tags = addEntityTag(tags, { entity_type: 'company', entity_id: ' Tata  Motors' }).tags;
assert.deepEqual(tags, [{ entity_type: 'company', entity_id: 'tata motors' }]);
assert.equal(addEntityTag(tags, { entity_type: 'company', entity_id: 'TATA motors' }).tags.length, 1);
assert.equal(addEntityTag(tags, { entity_type: 'domain', entity_id: 'tata motors' }).tags.length, 2);
assert.equal(addEntityTag(tags, { entity_type: 'company', entity_id: '   ' }).error, 'blank');
assert.equal(addEntityTag(tags, { entity_type: 'company', entity_id: 'x'.repeat(201) }).error, 'too_long');
const fullTags = Array.from({ length: MAX_ENTITY_TAGS }, (_, i) => ({ entity_type: 'domain', entity_id: `d${i}` }));
assert.equal(addEntityTag(fullTags, { entity_type: 'domain', entity_id: 'one more' }).error, 'too_many');
assert.equal(flockCopy.mentions(1), '1 Drop');
assert.equal(flockCopy.mentions(4), '4 Drops');

// Only server-validated mentions link; unknown handles, emails, and tags without a letter stay text.
const mentions = [{ user_id: 'u-sam', handle: 'sam' }];
assert.deepEqual(splitFloorText('Thanks @Sam for the #CloseOut, ping @nobody', mentions), [
  { kind: 'text', value: 'Thanks ' },
  { kind: 'mention', value: '@Sam', userId: 'u-sam' },
  { kind: 'text', value: ' for the ' },
  { kind: 'hashtag', value: '#CloseOut', tag: 'closeout' },
  { kind: 'text', value: ', ping @nobody' },
]);
assert.deepEqual(splitFloorText('mail sam@sam.com #2024 a#b &#39; x.com/#top', mentions), [
  { kind: 'text', value: 'mail sam@sam.com #2024 a#b &#39; x.com/#top' },
]);
assert.deepEqual(splitFloorText('', mentions), [{ kind: 'text', value: '' }]);
assert.deepEqual(splitFloorText(`@${'s'.repeat(31)}`, [{ user_id: 'u', handle: 's'.repeat(31) }]), [
  { kind: 'text', value: `@${'s'.repeat(31)}` },
]);
assert.equal(splitFloorText('#q4_push!').find((part) => part.kind === 'hashtag')?.value, '#q4_push');

assert.deepEqual(mentionQueryAt('hey @Sa', 7), { start: 4, query: 'sa' });
assert.deepEqual(mentionQueryAt('@', 1), { start: 0, query: '' });
assert.equal(mentionQueryAt('mail sam@ex', 11), null);
assert.equal(mentionQueryAt('hey @sam done', 13), null);
assert.deepEqual(insertMention('hey @sa and', 7, 'sam_k'), { text: 'hey @sam_k  and', caret: 11 });
assert.deepEqual(insertMention('no mention', 4, 'sam'), { text: 'no mention', caret: 4 });

const people = [
  { id: '1', name: 'Alex Sam', handle: 'alex' },
  { id: '2', name: 'Sam Lee', handle: 'slee' },
  { id: '3', name: 'No Handle', handle: null },
  { id: '4', name: 'Pat', handle: 'samantha' },
];
assert.deepEqual(
  mentionCandidates(people, 'sam').map((p) => p.id),
  ['2', '4', '1'],
);
assert.equal(mentionCandidates(people, '').length, 3);
assert.equal(mentionCandidates(people, '', 2).length, 2);

assert.equal(hubHref('domain', 'ev charging'), '/flock/topic/domain/ev%20charging');
assert.equal(hubHref('hashtag', 'closeout'), '/flock/topic/hashtag/closeout');
assert.equal(hashtagQuery(' #CloseOut '), 'closeout');
assert.equal(hashtagQuery('#2024'), null);
assert.equal(hashtagQuery('closeout'), null);
assert.equal(reportReasonReady('  ok '), false);
assert.equal(reportReasonReady('spam'), true);
assert.equal(reportReasonReady('x'.repeat(501)), false);
assert.equal(flockCopy.hubMentions30d(1), '1 Drop in the last 30 days');

// Formatting: blocks keep spacing, lists group, stray markers stay text.
assert.deepEqual(parseFloorBlocks('Closed it\nthanks team\n\n\n- trade-in\n- financing\n\n1. call\n2. close\n'), [
  { kind: 'para', lines: ['Closed it', 'thanks team'] },
  { kind: 'gap' },
  { kind: 'ul', items: ['trade-in', 'financing'] },
  { kind: 'gap' },
  { kind: 'ol', items: ['call', 'close'], start: 1 },
]);
assert.deepEqual(parseFloorBlocks('3) third\n4) fourth'), [{ kind: 'ol', items: ['third', 'fourth'], start: 3 }]);
assert.deepEqual(parseFloorBlocks('-5 degrees today'), [{ kind: 'para', lines: ['-5 degrees today'] }]);
assert.deepEqual(parseFloorInline('a **big *clutch* save** and *done*'), [
  { text: 'a ', bold: false, italic: false },
  { text: 'big ', bold: true, italic: false },
  { text: 'clutch', bold: true, italic: true },
  { text: ' save', bold: true, italic: false },
  { text: ' and ', bold: false, italic: false },
  { text: 'done', bold: false, italic: true },
]);
assert.deepEqual(parseFloorInline('2 * 3 * 4 and ** nope **'), [{ text: '2 * 3 * 4 and ** nope **', bold: false, italic: false }]);

assert.deepEqual(toggleWrap('great save', 0, 5, '**', 'text'), { text: '**great** save', start: 2, end: 7 });
assert.deepEqual(toggleWrap('**great** save', 2, 7, '**', 'text'), { text: 'great save', start: 0, end: 5 });
assert.deepEqual(toggleWrap('**great** save', 0, 9, '**', 'text'), { text: 'great save', start: 0, end: 5 });
assert.deepEqual(toggleWrap('hi ', 3, 3, '*', 'text'), { text: 'hi *text*', start: 4, end: 8 });

assert.deepEqual(toggleList('one\ntwo', 0, 7, 'ul'), { text: '- one\n- two', start: 11, end: 11 });
assert.equal(toggleList('- one\n- two', 0, 11, 'ul').text, 'one\ntwo');
assert.equal(toggleList('- one\n\ntwo', 0, 10, 'ol').text, '1. one\n\n2. two');
assert.equal(toggleList('intro\nitem', 7, 7, 'ul').text, 'intro\n- item');
assert.equal(toggleList('', 0, 0, 'ul').text, '- ');
assert.deepEqual(insertAtSelection('nice deal', 5, 9, '🔥'), { text: 'nice 🔥', start: 7, end: 7 });

// Live editor: spans with positions, rich-text style toggles, and list typing.
assert.deepEqual(inlineSpans('a **big** win'), [{ kind: 'bold', start: 2, end: 9, innerStart: 4, innerEnd: 7 }]);
assert.deepEqual(inlineSpans('**a *b* c**').map((span) => span.kind), ['bold', 'italic']);
assert.deepEqual(formatStateAt('a **big** win', 5), { bold: true, italic: false, ul: false, ol: false });
assert.deepEqual(formatStateAt('x\n2. item', 6), { bold: false, italic: false, ul: false, ol: true });
assert.equal(formatStateAt('- item', 3).ul, true);
assert.deepEqual(toggleInline('great save', 2, 2, 'bold'), { text: '**great** save', start: 4, end: 4 });
assert.deepEqual(toggleInline('**great** save', 4, 4, 'bold'), { text: 'great save', start: 2, end: 2 });
assert.deepEqual(toggleInline('hi ', 3, 3, 'italic'), { text: 'hi **', start: 4, end: 4 });
assert.deepEqual(toggleInline('great save', 0, 6, 'italic'), { text: '*great* save', start: 1, end: 6 });
assert.equal(toggleInline('**great**', 2, 7, 'italic').text, '***great***');
assert.deepEqual(continueList('- one', 5, 5), { text: '- one\n- ', start: 8, end: 8 });
assert.deepEqual(continueList('2. two', 6, 6), { text: '2. two\n3. ', start: 10, end: 10 });
assert.deepEqual(continueList('- one\n- ', 8, 8), { text: '- one\n', start: 6, end: 6 });
assert.equal(continueList('plain', 5, 5), null);
assert.deepEqual(removeListMarker('a\n- ', 4, 4), { text: 'a\n', start: 2, end: 2 });
assert.equal(removeListMarker('- x', 3, 3), null);

assert.deepEqual([...NEWS_LENSES], ['all', 'industry', 'company', 'store']);
assert.equal(parseNewsLens('industry'), 'industry');
assert.equal(parseNewsLens('everything'), 'all');
assert.equal(parseNewsLens(null), 'all');
assert.equal(parseNewsKind('store'), 'store');
assert.equal(parseNewsKind('tweet'), null);
assert.equal(newsHref('market', 'a b'), '/flock/news/market/a%20b');
assert.equal(newsLensHref('all'), '/flock/news');
assert.equal(newsLensHref('store'), '/flock/news?lens=store');
assert.equal(safeNewsUrl('javascript:alert(1)'), null);
assert.equal(safeNewsUrl(' https://reuters.com/x '), 'https://reuters.com/x');
assert.equal(newsHost('https://www.reuters.com/autos/kia'), 'reuters.com');
assert.equal(newsHost('ftp://x'), '');
const quiet = { loading: false, failed: false, drops: 0, unassigned: false };
assert.equal(showsNewsFallback('floor', quiet), true);
assert.equal(showsNewsFallback('forYou', quiet), true);
assert.equal(showsNewsFallback('mine', quiet), false);
assert.equal(showsNewsFallback('floor', { ...quiet, drops: 1 }), false);
assert.equal(showsNewsFallback('floor', { ...quiet, loading: true }), false);
assert.equal(showsNewsFallback('floor', { ...quiet, unassigned: true }), false);

assert.equal(newsAuthor({ source_name: ' Reuters ', subject: 'Kia', kind: 'company' }), 'Reuters');
assert.equal(newsAuthor({ source_name: null, subject: 'Store data', kind: 'store' }), 'Store data');
assert.equal(newsHandle('MIT Technology Review'), '@mittechnologyre');
assert.equal(newsHandle('!!!'), '@news');
assert.equal(newsInitials('MIT Technology Review'), 'MT');
assert.equal(newsInitials('Reuters'), 'RE');
assert.equal(newsTone('Reuters'), newsTone('reuters'));
const top = { id: 'a', at: '2026-10-06T10:00:00Z' };
assert.equal(countNewer([{ id: 'b', at: '2026-10-06T11:00:00Z' }, top, { id: 'c', at: '2026-10-06T09:00:00Z' }], top), 1);
assert.equal(countNewer([top], undefined), 0);

const clock = Date.parse('2026-10-06T12:00:00Z');
assert.equal(shortAge('2026-10-06T11:59:30Z', clock), '30s');
assert.equal(shortAge('2026-10-06T11:15:00Z', clock), '45m');
assert.equal(shortAge('2026-10-06T09:00:00Z', clock), '3h');
assert.equal(shortAge('2026-10-04T12:00:00Z', clock), '2d');
assert.equal(shortAge('not a date', clock), '');

const story = (id: string, category: string | null, at: string, source: string | null = 'Reuters') => ({
  kind: 'market',
  id,
  headline: `Story ${id}`,
  lens_label: 'Industry',
  category_label: category,
  source_name: source,
  at,
});
const happening = happeningTopics(
  [
    story('r1', 'Rates and prices', '2026-10-28T10:00:00Z', 'MarketWatch'),
    story('r2', 'Rates and prices', '2026-10-29T10:00:00Z', 'CBT News'),
    story('r3', 'Rates and prices', '2026-10-27T10:00:00Z', 'MarketWatch'),
    story('c1', 'Competitors', '2026-10-29T12:00:00Z', null),
    story('u1', null, '2026-10-26T12:00:00Z'),
  ],
  new Set(['market:r2']),
  2,
);
assert.deepEqual(
  happening.map((t) => [t.label, t.lead.id, t.count, t.sources]),
  [
    ['Rates and prices', 'r1', 3, ['CBT News', 'MarketWatch']],
    ['Competitors', 'c1', 1, []],
  ],
);
assert.equal(happeningTopics([story('u1', null, '2026-10-26T12:00:00Z')])[0].label, 'Industry');
assert.equal(flockCopy.topicStories(3, 'CBT News, MarketWatch'), '3 stories · CBT News, MarketWatch');
assert.equal(flockCopy.topicStories(1, ''), '1 story');
assert.equal(flockCopy.trendingIn('Automotive'), 'Trending in Automotive');

const headline = (id: string, text: string, source: string, at: string) => ({
  ...story(id, 'Market talk', at, source),
  headline: text,
  summary: '',
});
const trending = trendingTerms(
  [
    headline('a', "EV tax credit ends as Tesla's sales slow", 'CBT News', '2026-10-29T10:00:00Z'),
    headline('b', 'Dealers rush buyers before the EV tax credit expires', 'Autoblog', '2026-10-28T10:00:00Z'),
    headline('c', 'Tesla cuts Model Y prices again', 'Electrek', '2026-10-27T10:00:00Z'),
    headline('d', 'Automotive retail sales climb in October', 'MarketWatch', '2026-10-26T10:00:00Z'),
    headline('e', 'Why automotive lenders tighten auto loan terms', 'Reuters', '2026-10-25T10:00:00Z'),
  ],
  'Automotive',
);
assert.deepEqual(
  trending.map((t) => [t.term, t.count, t.lead.id]),
  [
    ['EV tax credit', 2, 'a'],
    ['Tesla', 2, 'a'],
  ],
);
assert.deepEqual(trending[0].sources, ['CBT News', 'Autoblog']);
assert.deepEqual(trendingTerms([headline('a', 'One story only', 'X', '2026-10-29T10:00:00Z')]), []);

console.log('deal feed model tests passed');
