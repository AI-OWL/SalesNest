/**
 * Deal Feed view helpers. Copy lives in lib/wording/flock.
 * Run: npx tsx src/features/deal-feed/model.test.ts
 */

export type ReplyNode = {
  id: string;
  parent_comment_id: string | null;
};

export function groupReplies<T extends ReplyNode>(replies: T[]): {
  roots: T[];
  children: Map<string, T[]>;
} {
  const ids = new Set(replies.map((reply) => reply.id));
  const roots: T[] = [];
  const children = new Map<string, T[]>();
  for (const reply of replies) {
    const parent = reply.parent_comment_id;
    if (parent && ids.has(parent)) {
      const list = children.get(parent) ?? [];
      list.push(reply);
      children.set(parent, list);
    } else {
      roots.push(reply);
    }
  }
  return { roots, children };
}

/** Threads nest without limit in the data; the screen indents this many levels, then flattens. */
export const MAX_VISUAL_DEPTH = 2;
export const MAX_REPLY_CHARS = 2000;
export const MAX_SHARE_NOTE_CHARS = 500;

export type ReplyTreeNode<T> = { reply: T; children: ReplyTreeNode<T>[] };

/**
 * Nests Replies under their parents in arrival order. A Reply whose parent is not in the list
 * (held for review, or cut by paging) starts its own branch. A removed Reply stays only while
 * something live still hangs under it.
 */
export function buildReplyTree<T extends ReplyNode & { is_deleted?: boolean }>(replies: readonly T[]): ReplyTreeNode<T>[] {
  const nodes = new Map<string, ReplyTreeNode<T>>();
  for (const reply of replies) nodes.set(reply.id, { reply, children: [] });
  const roots: ReplyTreeNode<T>[] = [];
  for (const reply of replies) {
    const node = nodes.get(reply.id)!;
    const parent = reply.parent_comment_id ? nodes.get(reply.parent_comment_id) : undefined;
    if (parent && parent !== node) parent.children.push(node);
    else roots.push(node);
  }
  const prune = (list: ReplyTreeNode<T>[]): ReplyTreeNode<T>[] =>
    list
      .map((node) => ({ reply: node.reply, children: prune(node.children) }))
      .filter((node) => !node.reply.is_deleted || node.children.length > 0);
  return prune(roots);
}

export function countReplies<T>(nodes: readonly ReplyTreeNode<T>[]): number {
  return nodes.reduce((total, node) => total + 1 + countReplies(node.children), 0);
}

/** Every Reply under these nodes, parents before their children. */
export function flattenReplies<T>(nodes: readonly ReplyTreeNode<T>[]): T[] {
  return nodes.flatMap((node) => [node.reply, ...flattenReplies(node.children)]);
}

export type ToggleState = { active: boolean; count: number };

export function nextToggle(state: ToggleState): ToggleState {
  return state.active
    ? { active: false, count: Math.max(0, state.count - 1) }
    : { active: true, count: state.count + 1 };
}

export const MAX_ENTITY_TAGS = 3;
export const MAX_ENTITY_TAG_CHARS = 200;
export const SEARCH_DEBOUNCE_MS = 300;

/** Same canonical form the server and Track use, so the chip shows what will be stored. */
export function normalizeEntityTag(raw: string): string {
  return raw.split(/\s+/).filter(Boolean).join(' ').toLowerCase();
}

export function addEntityTag<T extends { entity_type: string; entity_id: string }>(
  tags: readonly T[],
  next: T,
): { tags: T[]; error: 'blank' | 'too_long' | 'too_many' | null } {
  const entityId = normalizeEntityTag(next.entity_id);
  if (!entityId) return { tags: [...tags], error: 'blank' };
  if (entityId.length > MAX_ENTITY_TAG_CHARS) return { tags: [...tags], error: 'too_long' };
  if (tags.some((tag) => tag.entity_type === next.entity_type && tag.entity_id === entityId)) {
    return { tags: [...tags], error: null };
  }
  if (tags.length >= MAX_ENTITY_TAGS) return { tags: [...tags], error: 'too_many' };
  return { tags: [...tags, { ...next, entity_id: entityId }], error: null };
}

export function floorName(full: string | null | undefined): string {
  const first = (full || '').trim().split(/\s+/)[0];
  return first || 'Teammate';
}

export function floorHandle(full: string | null | undefined): string {
  const handle = floorName(full).toLowerCase().replace(/[^a-z0-9]/g, '');
  return `@${handle || 'floor'}`;
}

export function floorProfileLine(role: string | null | undefined, xp: number | null | undefined): string {
  const title = (role || '').trim() || 'Sales rep';
  const exp = typeof xp === 'number' && Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;
  return `${title} · ${exp.toLocaleString('en-US')} XP`;
}

export function floorInitials(full: string | null | undefined): string {
  const parts = (full || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  const first = parts[0]?.[0]?.toUpperCase() ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0]?.toUpperCase() ?? '' : '';
  return `${first}${last}`;
}

export function formatFloorTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed);
}

export const MAX_DROP_MEDIA = 10;
export const MAX_DROP_CHARS = 10000;
/** Shape it rewrites through a model with a short output budget; longer drafts skip it. */
export const MAX_SHAPE_CHARS = 2000;
export const MAX_CAPTION_CHARS = 500;
export const MAX_VIDEO_SECONDS = 90;

export type MediaLayout = 'single' | 'two' | 'grid' | 'strip';

/** Past four items the grid becomes a horizontal strip so ten photos never stack into one long column. */
export function mediaLayout(count: number): MediaLayout {
  if (count <= 1) return 'single';
  if (count === 2) return 'two';
  if (count <= 4) return 'grid';
  return 'strip';
}

export function sortMedia<T extends { order_index: number }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.order_index - b.order_index);
}

/** One dealer is implicit. Several start on the last one used, if it is still assigned; otherwise nothing is preselected. */
export function pickDefaultDealer(dealers: readonly { id: string }[], lastUsed: string | null | undefined): string {
  if (dealers.length === 1) return dealers[0].id;
  if (lastUsed && dealers.some((dealer) => dealer.id === lastUsed)) return lastUsed;
  return '';
}

export function overallProgress(fractions: readonly number[]): number {
  if (!fractions.length) return 0;
  const total = fractions.reduce((sum, value) => sum + Math.min(1, Math.max(0, value || 0)), 0);
  return Math.round((total / fractions.length) * 100);
}

export function capAttachments<T>(current: readonly T[], incoming: readonly T[], max = MAX_DROP_MEDIA): { kept: T[]; dropped: number } {
  const room = Math.max(0, max - current.length);
  return { kept: [...current, ...incoming.slice(0, room)], dropped: Math.max(0, incoming.length - room) };
}

export function dropStatusLine(status: string, pending: string, rejected: string): string | null {
  if (status === 'pending' || status === 'flagged') return pending;
  if (status === 'rejected') return rejected;
  return null;
}

export type FloorTextPart =
  | { kind: 'text'; value: string }
  | { kind: 'mention'; value: string; userId: string }
  | { kind: 'hashtag'; value: string; tag: string };

export const MAX_MENTION_SUGGESTIONS = 6;
// Same boundaries as the server parser: no "@" after a word char, "@", or "." (emails);
// no "#" after a word char, "&", "#", or "/" (entities, URL fragments).
const FLOOR_TOKEN = /([@#])([A-Za-z0-9_]{1,50})(?![A-Za-z0-9_])/g;
const MENTION_BLOCKED_BEFORE = /[A-Za-z0-9_@.]/;
const HASHTAG_BLOCKED_BEFORE = /[A-Za-z0-9_&#/]/;

/** Links only real mentions (the server's list) and hashtags with a letter. Everything else stays text. */
export function splitFloorText(text: string, mentions: { user_id: string; handle: string }[] = []): FloorTextPart[] {
  const byHandle = new Map(mentions.map((m) => [m.handle.toLowerCase(), m.user_id]));
  const parts: FloorTextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(FLOOR_TOKEN)) {
    const [whole, sigil, word] = match;
    const at = match.index ?? 0;
    const before = at > 0 ? text[at - 1] : '';
    let part: FloorTextPart | null = null;
    if (sigil === '@' && word.length <= 30 && !MENTION_BLOCKED_BEFORE.test(before)) {
      const userId = byHandle.get(word.toLowerCase());
      if (userId) part = { kind: 'mention', value: whole, userId };
    } else if (sigil === '#' && !HASHTAG_BLOCKED_BEFORE.test(before) && /[a-z]/i.test(word)) {
      part = { kind: 'hashtag', value: whole, tag: word.toLowerCase() };
    }
    if (!part) continue;
    if (at > last) parts.push({ kind: 'text', value: text.slice(last, at) });
    parts.push(part);
    last = at + whole.length;
  }
  if (last < text.length || parts.length === 0) parts.push({ kind: 'text', value: text.slice(last) });
  return parts;
}

/** The "@partial" being typed right before the caret, or null when the caret is not in one. */
export function mentionQueryAt(text: string, caret: number): { start: number; query: string } | null {
  const head = text.slice(0, caret);
  const match = /(^|[^A-Za-z0-9_@.])@([A-Za-z0-9_]{0,30})$/.exec(head);
  if (!match) return null;
  return { start: caret - match[2].length - 1, query: match[2].toLowerCase() };
}

export function insertMention(text: string, caret: number, handle: string): { text: string; caret: number } {
  const open = mentionQueryAt(text, caret);
  if (!open) return { text, caret };
  const inserted = `@${handle} `;
  return {
    text: text.slice(0, open.start) + inserted + text.slice(caret),
    caret: open.start + inserted.length,
  };
}

export function mentionCandidates<T extends { name: string; handle?: string | null }>(
  people: T[],
  query: string,
  limit = MAX_MENTION_SUGGESTIONS,
): (T & { handle: string })[] {
  const q = query.toLowerCase();
  const withHandle = people.filter((p): p is T & { handle: string } => Boolean(p.handle));
  const starts = withHandle.filter((p) => p.handle.startsWith(q) || p.name.toLowerCase().startsWith(q));
  const contains = withHandle.filter(
    (p) => !starts.includes(p) && (p.handle.includes(q) || p.name.toLowerCase().includes(q)),
  );
  return [...starts, ...contains].slice(0, limit);
}

export function hubHref(type: 'company' | 'domain' | 'hashtag', id: string): string {
  return `/flock/topic/${type}/${encodeURIComponent(id)}`;
}

export const MIN_REPORT_REASON = 3;
export const MAX_REPORT_REASON = 500;

export function reportReasonReady(reason: string): boolean {
  const cleaned = reason.trim();
  return cleaned.length >= MIN_REPORT_REASON && cleaned.length <= MAX_REPORT_REASON;
}

/** "#Closing" in the search box opens the topic hub for "closing". */
export function hashtagQuery(query: string): string | null {
  const match = /^#([A-Za-z0-9_]{1,50})$/.exec(query.trim());
  if (!match || !/[a-z]/i.test(match[1])) return null;
  return match[1].toLowerCase();
}

/*
 * Light formatting. The text is stored as typed, so it stays readable anywhere it is shown raw
 * (search, notifications): **bold**, *italic*, "- " bullets, "1. " numbered lines, blank lines.
 */
export type FloorInline = { text: string; bold: boolean; italic: boolean };
export type FloorBlock =
  | { kind: 'para'; lines: string[] }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[]; start: number }
  | { kind: 'gap' };

const BULLET_LINE = /^\s*[-•]\s+(.*)$/;
const NUMBER_LINE = /^\s*(\d{1,3})[.)]\s+(.*)$/;

export function parseFloorBlocks(text: string): FloorBlock[] {
  const blocks: FloorBlock[] = [];
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const last = blocks[blocks.length - 1];
    const bullet = BULLET_LINE.exec(line);
    const numbered = bullet ? null : NUMBER_LINE.exec(line);
    if (bullet) {
      if (last?.kind === 'ul') last.items.push(bullet[1]);
      else blocks.push({ kind: 'ul', items: [bullet[1]] });
    } else if (numbered) {
      if (last?.kind === 'ol') last.items.push(numbered[2]);
      else blocks.push({ kind: 'ol', items: [numbered[2]], start: Number(numbered[1]) });
    } else if (!line.trim()) {
      if (last && last.kind !== 'gap') blocks.push({ kind: 'gap' });
    } else if (last?.kind === 'para') {
      last.lines.push(line);
    } else {
      blocks.push({ kind: 'para', lines: [line] });
    }
  }
  while (blocks[blocks.length - 1]?.kind === 'gap') blocks.pop();
  return blocks;
}

const INLINE_MARK = /\*\*([^\s*](?:[\s\S]*?[^\s])?)\*\*|\*([^\s*](?:[\s\S]*?[^\s*])?)\*/g;

export function parseFloorInline(line: string, bold = false, italic = false): FloorInline[] {
  const parts: FloorInline[] = [];
  let last = 0;
  for (const match of line.matchAll(INLINE_MARK)) {
    const at = match.index ?? 0;
    if (at > last) parts.push({ text: line.slice(last, at), bold, italic });
    if (match[1] != null) parts.push(...parseFloorInline(match[1], true, italic));
    else parts.push(...parseFloorInline(match[2], bold, true));
    last = at + match[0].length;
  }
  if (last < line.length || parts.length === 0) parts.push({ text: line.slice(last), bold, italic });
  return parts;
}

export type TextEdit = { text: string; start: number; end: number };

export function insertAtSelection(text: string, start: number, end: number, value: string): TextEdit {
  const caret = start + value.length;
  return { text: text.slice(0, start) + value + text.slice(end), start: caret, end: caret };
}

/** Wraps the selection in a marker, or removes it when the selection is already wrapped. */
export function toggleWrap(text: string, start: number, end: number, marker: string, placeholder: string): TextEdit {
  const m = marker.length;
  const before = text.slice(Math.max(0, start - m), start);
  const after = text.slice(end, end + m);
  if (before === marker && after === marker) {
    return { text: text.slice(0, start - m) + text.slice(start, end) + text.slice(end + m), start: start - m, end: end - m };
  }
  const chosen = text.slice(start, end);
  if (chosen.length >= 2 * m && chosen.startsWith(marker) && chosen.endsWith(marker)) {
    const inner = chosen.slice(m, chosen.length - m);
    return { text: text.slice(0, start) + inner + text.slice(end), start, end: start + inner.length };
  }
  const inner = chosen || placeholder;
  return {
    text: text.slice(0, start) + marker + inner + marker + text.slice(end),
    start: start + m,
    end: start + m + inner.length,
  };
}

/** Turns every line touched by the selection into a list line, or back into plain lines. */
export function toggleList(text: string, start: number, end: number, kind: 'ul' | 'ol'): TextEdit {
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  const lastChar = end > start && text[end - 1] === '\n' ? end - 1 : end;
  const nextBreak = text.indexOf('\n', lastChar);
  const lineEnd = nextBreak === -1 ? text.length : nextBreak;
  const lines = text.slice(lineStart, lineEnd).split('\n');
  const pattern = kind === 'ul' ? BULLET_LINE : NUMBER_LINE;
  const skipBlank = lines.length > 1;
  const allListed = lines.every((line) => (skipBlank && !line.trim()) || pattern.test(line));
  let count = 0;
  const next = lines.map((line) => {
    if (skipBlank && !line.trim()) return line;
    if (allListed) {
      const match = pattern.exec(line);
      return match ? match[match.length - 1] : line;
    }
    const bare = (BULLET_LINE.exec(line)?.[1] ?? NUMBER_LINE.exec(line)?.[2] ?? line).trimStart();
    count += 1;
    return kind === 'ul' ? `- ${bare}` : `${count}. ${bare}`;
  });
  const block = next.join('\n');
  const caret = lineStart + block.length;
  return { text: text.slice(0, lineStart) + block + text.slice(lineEnd), start: caret, end: caret };
}

/** One **bold** or *italic* run inside a line, with offsets relative to the line. `inner` excludes the markers. */
export type InlineSpan = { kind: 'bold' | 'italic'; start: number; end: number; innerStart: number; innerEnd: number };

/** The same runs `parseFloorInline` renders, with positions, so the editor can style and toggle them in place. */
export function inlineSpans(line: string, offset = 0): InlineSpan[] {
  const spans: InlineSpan[] = [];
  for (const match of line.matchAll(INLINE_MARK)) {
    const at = (match.index ?? 0) + offset;
    const bold = match[1] != null;
    const m = bold ? 2 : 1;
    const inner = bold ? match[1] : match[2];
    const span: InlineSpan = {
      kind: bold ? 'bold' : 'italic',
      start: at,
      end: at + match[0].length,
      innerStart: at + m,
      innerEnd: at + m + inner.length,
    };
    spans.push(span, ...inlineSpans(inner, span.innerStart));
  }
  return spans;
}

const LIST_PREFIX = /^(\s*)([-•]|(\d{1,3})([.)]))\s+/;

function lineBounds(text: string, at: number): [number, number] {
  const start = text.lastIndexOf('\n', at - 1) + 1;
  const next = text.indexOf('\n', at);
  return [start, next === -1 ? text.length : next];
}

export type FormatState = { bold: boolean; italic: boolean; ul: boolean; ol: boolean };

/** What the caret (or selection start) sits inside, for lighting up toolbar buttons. */
export function formatStateAt(text: string, start: number, end = start): FormatState {
  const [lineStart, lineEnd] = lineBounds(text, start);
  const line = text.slice(lineStart, lineEnd);
  const inside = (kind: InlineSpan['kind']) =>
    inlineSpans(line, lineStart).some((span) => span.kind === kind && span.innerStart <= start && end <= span.innerEnd);
  return {
    bold: inside('bold'),
    italic: inside('italic'),
    ul: BULLET_LINE.test(line),
    ol: !BULLET_LINE.test(line) && NUMBER_LINE.test(line),
  };
}

/**
 * Bold or italic like a rich-text editor: with no selection it formats the word under the caret,
 * or opens an empty pair to type into; inside an existing run it removes that run's markers.
 */
export function toggleInline(text: string, start: number, end: number, kind: 'bold' | 'italic'): TextEdit {
  const marker = kind === 'bold' ? '**' : '*';
  const m = marker.length;
  const [lineStart, lineEnd] = lineBounds(text, start);
  const enclosing = inlineSpans(text.slice(lineStart, lineEnd), lineStart)
    .filter((span) => span.kind === kind && span.innerStart <= start && end <= span.innerEnd)
    .pop();
  if (enclosing) {
    const unwrapped =
      text.slice(0, enclosing.start) + text.slice(enclosing.innerStart, enclosing.innerEnd) + text.slice(enclosing.end);
    return { text: unwrapped, start: start - m, end: end - m };
  }
  if (start === end) {
    let from = start;
    let to = end;
    while (from > lineStart && /[\p{L}\p{N}_'’-]/u.test(text[from - 1])) from -= 1;
    while (to < lineEnd && /[\p{L}\p{N}_'’-]/u.test(text[to])) to += 1;
    if (from === to) {
      return { text: text.slice(0, start) + marker + marker + text.slice(end), start: start + m, end: start + m };
    }
    const wrapped = text.slice(0, from) + marker + text.slice(from, to) + marker + text.slice(to);
    return { text: wrapped, start: start + m, end: start + m };
  }
  let from = start;
  let to = end;
  while (from < to && /\s/.test(text[from])) from += 1;
  while (to > from && /\s/.test(text[to - 1])) to -= 1;
  if (from === to) return { text, start, end };
  const wrapped = text.slice(0, from) + marker + text.slice(from, to) + marker + text.slice(to);
  return { text: wrapped, start: from + m, end: to + m };
}

/**
 * Enter inside a list: continues it ("- " or the next number). Enter on an empty item ends the list.
 * Returns null when the caret is not on a list line, so the browser inserts a plain newline.
 */
export function continueList(text: string, start: number, end: number): TextEdit | null {
  const [lineStart] = lineBounds(text, start);
  const line = text.slice(lineStart, lineBounds(text, start)[1]);
  const prefix = LIST_PREFIX.exec(line);
  if (!prefix || start - lineStart < prefix[0].length) return null;
  if (!line.slice(prefix[0].length).trim()) {
    return { text: text.slice(0, lineStart) + text.slice(lineStart + line.length), start: lineStart, end: lineStart };
  }
  const nextMarker = prefix[3] ? `${Number(prefix[3]) + 1}${prefix[4]}` : prefix[2];
  const insert = `\n${prefix[1]}${nextMarker} `;
  return insertAtSelection(text, start, end, insert);
}

/** Backspace right after a list marker removes the marker instead of one space. */
export function removeListMarker(text: string, start: number, end: number): TextEdit | null {
  if (start !== end) return null;
  const [lineStart] = lineBounds(text, start);
  const prefix = LIST_PREFIX.exec(text.slice(lineStart, start));
  if (!prefix || lineStart + prefix[0].length !== start) return null;
  return { text: text.slice(0, lineStart) + text.slice(start), start: lineStart, end: lineStart };
}

export const NEWS_LENSES = ['all', 'industry', 'company', 'store'] as const;
export type NewsLensId = (typeof NEWS_LENSES)[number];
export const NEWS_KINDS = ['market', 'company', 'store'] as const;
export type NewsKindId = (typeof NEWS_KINDS)[number];
export const NEWS_RAIL_ITEMS = 3;

export function parseNewsLens(raw: string | null | undefined): NewsLensId {
  return (NEWS_LENSES as readonly string[]).includes(raw ?? '') ? (raw as NewsLensId) : 'all';
}

export function parseNewsKind(raw: string | null | undefined): NewsKindId | null {
  return (NEWS_KINDS as readonly string[]).includes(raw ?? '') ? (raw as NewsKindId) : null;
}

export function newsHref(kind: NewsKindId, id: string): string {
  return `/flock/news/${kind}/${encodeURIComponent(id)}`;
}

export function newsLensHref(lens: NewsLensId): string {
  return lens === 'all' ? '/flock/news' : `/flock/news?lens=${lens}`;
}

/** Only http(s) links leave the app. */
export function safeNewsUrl(raw: string | null | undefined): string | null {
  const value = (raw ?? '').trim();
  return /^https?:\/\//i.test(value) ? value : null;
}

export function newsHost(raw: string | null | undefined): string {
  const url = safeNewsUrl(raw);
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Floor and For you show news in place of an empty column; other tabs keep their own empty copy. */
export function showsNewsFallback(view: string, state: { loading: boolean; failed: boolean; drops: number; unassigned: boolean }): boolean {
  return (view === 'floor' || view === 'forYou') && !state.loading && !state.failed && !state.unassigned && state.drops === 0;
}

const NEWS_AVATAR_TONES = ['var(--blue)', 'var(--sn-teal)', 'var(--a)', 'var(--r)', 'var(--t2)'] as const;

/** Who a news item reads as "from": the outlet when there is one, else the subject. */
export function newsAuthor(item: { source_name?: string | null; subject: string; kind: string }): string {
  const outlet = (item.source_name ?? '').trim();
  return outlet || item.subject.trim() || 'News';
}

export function newsHandle(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 15);
  return slug ? `@${slug}` : '@news';
}

export function newsInitials(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'N';
  return (words.length === 1 ? words[0].slice(0, 2) : `${words[0][0]}${words[1][0]}`).toUpperCase();
}

/** Same outlet, same colour, every time. */
export function newsTone(name: string): string {
  let hash = 0;
  for (const char of name.toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return NEWS_AVATAR_TONES[hash % NEWS_AVATAR_TONES.length];
}

/** Items in the latest head page that are newer than the top of what is on screen. */
export function countNewer(head: readonly { id: string; at: string }[], shownTop: { id: string; at: string } | undefined): number {
  if (!shownTop) return 0;
  const top = new Date(shownTop.at).getTime();
  return head.filter((item) => item.id !== shownTop.id && new Date(item.at).getTime() > top).length;
}

type TopicStory = {
  kind: string;
  id: string;
  headline: string;
  summary?: string;
  lens_label: string;
  category_label?: string | null;
  source_name?: string | null;
  at: string;
};

const TREND_STOPWORDS = new Set(
  (
    'a about above after again against ahead all also am amid an and any are as at be because been before being ' +
    'below between both but by can could did do does doing down during each few for from further get gets got had ' +
    'has have having he her here hers him his how i if in into is it its just me more most my new no nor not now of ' +
    'off on once one only or other our out over own per same says said she should so some such than that the their ' +
    'them then there these they this those through to too two under until up us very via was we were what when where ' +
    'which while who whom why will with would yet you your year years week weeks month months day days today latest ' +
    'live news report reports update updates video watch first top best big biggest set sets make makes may might ' +
    'like back still even well way ways three four five many much next last know need needs want see time inc ltd co'
  ).split(' '),
);

/** Too broad to trend alone in any industry, but fine inside a phrase ("retail sales"). */
const TREND_GENERIC = new Set(
  (
    'sales sale market markets industry business businesses company companies customer customers consumer consumers ' +
    'buyer buyers seller sellers deal deals growth demand plan plans data cost costs money people world global price ' +
    'prices rate rates firm firms group share shares stock stocks'
  ).split(' '),
);

export type TrendingTerm<T extends TopicStory> = { term: string; count: number; lead: T; sources: string[] };

/** Words and two-word phrases that show up across several different stories, X-trends style.
 *  `subject` words (the industry itself) never trend on their own. */
export function trendingTerms<T extends TopicStory>(items: T[], subject = '', limit = 4): TrendingTerm<T>[] {
  const banned = new Set(subject.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  const stories = new Map<string, Set<number>>();
  const spelling = new Map<string, Map<string, number>>();
  // A lone word trends only when it reads as a name: an acronym, or capitalised mid-sentence
  // in normal sentence-case text and never written in lowercase.
  const named = new Set<string>();
  const lowercase = new Set<string>();
  const keep = (word: string) => {
    const lower = word.toLowerCase();
    return lower.length > 1 && !/^\d/.test(lower) && !TREND_STOPWORDS.has(lower) && !banned.has(lower);
  };
  const add = (shown: string, index: number) => {
    const key = shown.toLowerCase();
    if (!stories.has(key)) stories.set(key, new Set());
    stories.get(key)!.add(index);
    const forms = spelling.get(key) ?? new Map<string, number>();
    forms.set(shown, (forms.get(shown) ?? 0) + 1);
    spelling.set(key, forms);
  };
  items.forEach((item, index) => {
    for (const sentence of `${item.headline}. ${item.summary ?? ''}`.split(/[.!?:;|]\s+/)) {
      const words = sentence
        .split(/[^A-Za-z0-9'&-]+/)
        .map((raw) => raw.replace(/^['&-]+|['&-]+$/g, '').replace(/'s$/i, ''))
        .filter(Boolean);
      const capitals = words.filter((w) => /^[A-Z]/.test(w)).length;
      const sentenceCase = capitals <= words.length / 2;
      words.forEach((word, i) => {
        const lower = word.toLowerCase();
        if (/^[A-Z][A-Z0-9&]{1,4}$/.test(word)) named.add(lower);
        else if (/^[a-z]/.test(word)) lowercase.add(lower);
        else if (i > 0 && sentenceCase) named.add(lower);
        if (!keep(word)) return;
        if (!TREND_GENERIC.has(lower)) add(word, index);
        let phrase = word;
        for (let n = 1; n <= 3; n++) {
          const next = words[i + n];
          if (!next || !keep(next)) break;
          phrase = `${phrase} ${next}`;
          add(phrase, index);
        }
      });
    }
  });

  const outlets = new Set(items.map((item) => item.source_name?.trim().toLowerCase()).filter(Boolean));
  const outletCount = (hits: Set<number>) =>
    new Set([...hits].map((i) => items[i].source_name?.trim().toLowerCase() || `story-${i}`)).size;
  const ranked = [...stories.entries()]
    .filter(
      ([key, hits]) =>
        outletCount(hits) >= 2 &&
        !outlets.has(key) &&
        (key.includes(' ') || (named.has(key) && !lowercase.has(key))),
    )
    .map(([key, hits]) => ({ key, hits, score: hits.size * (1 + 0.5 * (key.split(' ').length - 1)) }))
    .sort((a, b) => b.score - a.score || b.key.length - a.key.length);

  const picked: typeof ranked = [];
  for (const candidate of ranked) {
    const overlaps = picked.some(
      (p) =>
        p.key.split(' ').some((word) => candidate.key.split(' ').includes(word)) &&
        [...candidate.hits].filter((hit) => p.hits.has(hit)).length >= candidate.hits.size * 0.7,
    );
    if (!overlaps) picked.push(candidate);
    if (picked.length === limit) break;
  }

  return picked.map(({ key, hits }) => {
    const forms = [...(spelling.get(key) ?? new Map<string, number>()).entries()];
    const shown = forms.sort((a, b) => b[1] - a[1])[0]?.[0] ?? key;
    const matched = [...hits].map((i) => items[i]).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    const sources = [...new Set(matched.map((s) => s.source_name?.trim()).filter((s): s is string => Boolean(s)))];
    const term = shown === shown.toLowerCase() ? shown.charAt(0).toUpperCase() + shown.slice(1) : shown;
    return { term, count: hits.size, lead: matched[0], sources };
  });
}

export type HappeningTopic<T extends TopicStory> = { label: string; lead: T; count: number; sources: string[] };

/** X-style "What's happening": news grouped by topic, busiest topic first.
 *  Each topic leads with its newest story that is not already in Today's News. */
export function happeningTopics<T extends TopicStory>(
  items: T[],
  shown: Set<string> = new Set(),
  limit = 4,
): HappeningTopic<T>[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const label = item.category_label || item.lens_label;
    groups.set(label, [...(groups.get(label) ?? []), item]);
  }
  return [...groups.entries()]
    .map(([label, stories]) => {
      const newest = [...stories].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      const sources = [...new Set(newest.map((s) => s.source_name?.trim()).filter((s): s is string => Boolean(s)))];
      return {
        label,
        lead: newest.find((s) => !shown.has(`${s.kind}:${s.id}`)) ?? newest[0],
        count: stories.length,
        sources,
      };
    })
    .sort((a, b) => b.count - a.count || Date.parse(b.lead.at) - Date.parse(a.lead.at))
    .slice(0, limit);
}

/** X-style age: 45s, 12m, 3h, 2d, then the date. */
/** "22 hours ago", the way a news rail reads. */
export function longAge(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const minutes = Math.max(0, Math.floor((now - then) / 60000));
  const unit = (value: number, word: string) => `${value} ${word}${value === 1 ? '' : 's'} ago`;
  if (minutes < 1) return 'just now';
  if (minutes < 60) return unit(minutes, 'minute');
  if (minutes < 1440) return unit(Math.floor(minutes / 60), 'hour');
  if (minutes < 7 * 1440) return unit(Math.floor(minutes / 1440), 'day');
  return new Date(then).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function shortAge(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d`;
  return new Date(then).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
