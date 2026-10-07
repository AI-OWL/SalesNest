/**
 * Session rail view rules: which section a chat lives in, date groups, and the status dot.
 * Every chat shows in exactly one place: Pinned, then its folder, then Recents.
 */

import type { Chat, DeskFile, DeskState, Folder, OrganizedTurn } from './model';

export const RAIL_MIN_WIDTH = 260;
export const RAIL_DEFAULT_WIDTH = 320;
export const RAIL_COLLAPSE_AT = 200;

export function railMaxWidth(viewport: number): number {
  return Math.max(RAIL_MIN_WIDTH, Math.min(640, Math.round(viewport * 0.6)));
}

export function clampRailWidth(width: number, viewport: number): number {
  if (!Number.isFinite(width)) return RAIL_DEFAULT_WIDTH;
  return Math.min(railMaxWidth(viewport), Math.max(RAIL_MIN_WIDTH, Math.round(width)));
}

/** Shift-click range: everything between the anchor and the target in on-screen order. */
export function selectRange(order: string[], anchor: string | null, target: string): string[] {
  const end = order.indexOf(target);
  const start = anchor ? order.indexOf(anchor) : -1;
  if (end < 0) return [];
  if (start < 0) return [target];
  const [from, to] = start <= end ? [start, end] : [end, start];
  return order.slice(from, to + 1);
}

export function toDeskFile(uploaded: {
  id: string;
  file_name: string;
  chars: number;
  chunks: number;
  status: string;
}): DeskFile {
  return {
    id: uploaded.id,
    name: uploaded.file_name,
    chars: uploaded.chars,
    chunks: uploaded.chunks,
    searchable: uploaded.status === 'ready',
    addedAt: new Date().toISOString(),
  };
}

export type RailStatus = 'active' | 'stale' | 'historical' | 'draft';

export const RAIL_STATUS_LABEL: Record<RailStatus, string> = {
  active: 'Active: updated in the last 7 days',
  stale: 'Stale: no updates in over 7 days',
  historical: 'Historical: no updates in over 30 days',
  draft: 'Draft: nothing sent yet',
};

const DAY = 24 * 60 * 60 * 1000;

function byUpdated(a: Chat, b: Chat): number {
  return b.updatedAt.localeCompare(a.updatedAt);
}

export function chatStatus(chat: Chat, now: Date = new Date()): RailStatus {
  if (chat.turns.length === 0) return 'draft';
  if (chat.turns.some((turn) => turn.pending)) return 'active';
  const age = now.getTime() - new Date(chat.updatedAt).getTime();
  if (Number.isNaN(age) || age <= 7 * DAY) return 'active';
  if (age <= 30 * DAY) return 'stale';
  return 'historical';
}

export type RailSections = {
  pinned: Chat[];
  folders: { folder: Folder; chats: Chat[] }[];
  recents: Chat[];
};

export function railSections(state: DeskState): RailSections {
  const pinned = state.chats
    .filter((chat) => chat.pinned)
    .sort((a, b) => (b.pinnedAt ?? b.updatedAt).localeCompare(a.pinnedAt ?? a.updatedAt));
  const folderIds = new Set(state.folders.map((folder) => folder.id));
  const folders = state.folders.map((folder) => ({
    folder,
    chats: state.chats.filter((chat) => !chat.pinned && chat.folderId === folder.id).sort(byUpdated),
  }));
  const recents = state.chats
    .filter((chat) => !chat.pinned && (!chat.folderId || !folderIds.has(chat.folderId)))
    .sort(byUpdated);
  return { pinned, folders, recents };
}

/** The folder that opens by default: the one holding the most recent activity, else the newest folder. */
export function mostRecentFolderId(folders: { folder: Folder; chats: Chat[] }[]): string | null {
  let best: { id: string; at: string } | null = null;
  for (const { folder, chats } of folders) {
    const at = chats[0]?.updatedAt ?? folder.createdAt;
    if (!best || at > best.at) best = { id: folder.id, at };
  }
  return best?.id ?? null;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function dateGroupLabel(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return 'Older';
  const days = Math.round((startOfDay(now) - startOfDay(then)) / DAY);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days <= 7) return 'Previous 7 days';
  if (days <= 30) return 'Previous 30 days';
  const month = MONTHS[then.getMonth()];
  return then.getFullYear() === now.getFullYear() ? month : `${month} ${then.getFullYear()}`;
}

/** Groups keep the incoming order, so pass chats already sorted newest first. */
export function groupByDate(chats: Chat[], now: Date = new Date()): { label: string; chats: Chat[] }[] {
  const groups: { label: string; chats: Chat[] }[] = [];
  for (const chat of chats) {
    const label = dateGroupLabel(chat.updatedAt, now);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.chats.push(chat);
    else groups.push({ label, chats: [chat] });
  }
  return groups;
}

/** A filled-in brief so the card layout can be checked by eye. */
function demoBriefTurn(createdAt: string): OrganizedTurn {
  return {
    id: 'demo-turn-brief',
    createdAt,
    prompt: '412 Oak St, 3 bedroom ranch, 1,850 sqft\nprice: $489,000\ncondition: new roof 2024, original kitchen',
    sourceUrl: null,
    domain: 'Real estate',
    title: '412 Oak St, 3 bed ranch',
    status: 'unknown',
    statusDetail: '',
    overview:
      'A single-level 3 bedroom ranch with a new roof, on a quiet street next to Riverside Park. The kitchen is original, which is the main thing buyers will ask about.',
    coaching: 'Lead with the roof and the park, ask what matters most in their next home, and be upfront that the kitchen needs updating.',
    context: 'From your note and public sources.',
    customerNeeds: '',
    facts: [
      { key: 'price', label: 'Asking price', value: '$489,000', source: 'you_entered', origin: 'you', detail: 'You entered this' },
      { key: 'size', label: 'Size', value: '1,850 sqft', source: 'you_entered', origin: 'you', detail: 'You entered this' },
      { key: 'condition', label: 'Roof', value: 'New roof 2024', source: 'you_entered', origin: 'you', detail: 'You entered this' },
    ],
    questions: ['Property tax amount', 'Days on market'],
    practice: [],
    listingId: null,
    pulls: [
      { kind: 'you', label: 'Your note', status: 'ready', detail: 'Used the words you typed.' },
      { kind: 'web', label: 'Public web', status: 'ready', detail: 'Searched the public web.' },
      { kind: 'area', label: 'Area and market', status: 'ready', detail: 'Researched the area and market.' },
    ],
    pros: [
      { point: 'New roof, so no big repair bill soon', source: 'you', site: '' },
      { point: 'Walk to Riverside Park', source: 'web', site: 'homes.example' },
    ],
    cons: [{ point: 'Original kitchen', source: 'you', site: '', howToHandle: 'Price reflects it, and the layout makes an update simple.' }],
    insights: [
      { category: 'Schools', title: 'Maple Ridge Elementary', detail: 'A short walk away.', source: 'web', site: 'schools.example' },
      { category: 'Transit', title: 'Bus line to downtown', detail: 'Stop at the end of the street.', source: 'ai', site: '' },
    ],
    audiences: [
      { segment: 'Remote workers', why: 'The third bedroom works as an office.', pitch: 'Your office looks out on the park.' },
      { segment: 'First-time buyers', why: 'Move-in ready with a new roof.', pitch: 'The big repair is already done.' },
    ],
    outreach: {
      bestChannel: 'Call, then text',
      bestTime: 'Weekdays after 5 pm',
      opener: 'Hi, this is Sam with Oak Realty. You asked about 412 Oak St. Do you have two minutes?',
      voicemail: 'Hi, Sam here about 412 Oak St. Call or text me back when it suits you.',
      textMessage: 'Hi, Sam from Oak Realty about 412 Oak St. Want to see it this week?',
      emailSubject: '412 Oak St, next steps',
      emailBody: 'Thanks for asking about 412 Oak St. Happy to set up a showing at a time that works for you.',
      nextStep: 'Book a showing this week.',
      discoveryQuestions: ['What matters most in your next home?', 'When are you hoping to move?'],
      callFlow: ['Introduce yourself', 'Ask what they need', 'Share two matching highlights', 'Handle concerns', 'Book a showing'],
    },
    objections: [
      {
        question: 'Does the kitchen need a full remodel?',
        why: 'Worried about extra cost after buying',
        answer: 'The kitchen is original. The asking price reflects that, and I can share contractor estimates.',
        source: 'Your note',
        archetype: 'condition_worry',
      },
    ],
    sources: [{ url: 'https://schools.example/maple', host: 'schools.example' }],
    aiStatus: 'ready',
  };
}

/** Sample library for checking the rail by eye with `?railDemo=1`. Never saved. */
export function demoDesk(now: Date = new Date()): DeskState {
  const at = (daysAgo: number, hours = 0) => new Date(now.getTime() - daysAgo * DAY - hours * 3_600_000).toISOString();
  const turn = (title: string, createdAt: string) => ({
    id: `demo-turn-${title}`,
    createdAt,
    prompt: title,
    sourceUrl: null,
    domain: 'Real estate',
    title,
    status: 'unknown' as const,
    statusDetail: 'Sample session for previewing the rail.',
    overview: 'Sample session for previewing the rail.',
    context: '',
    customerNeeds: '',
    facts: [],
    questions: [],
    practice: [],
    listingId: null,
  });
  const chat = (id: string, title: string, updatedAt: string, extra: Partial<Chat> = {}): Chat => ({
    id,
    title,
    folderId: null,
    createdAt: updatedAt,
    updatedAt,
    turns: [turn(title, updatedAt)],
    ...extra,
  });
  return {
    folders: [
      {
        id: 'demo-folder-oak',
        name: 'Oak Street listings',
        createdAt: at(10),
        files: [
          {
            id: '00000000-0000-4000-8000-000000000001',
            name: 'Oak St listing flyer.pdf',
            chars: 8400,
            chunks: 9,
            searchable: true,
            addedAt: at(9),
          },
          {
            id: '00000000-0000-4000-8000-000000000002',
            name: 'Seller disclosure notes.docx',
            chars: 21000,
            chunks: 22,
            searchable: true,
            addedAt: at(8),
          },
        ],
      },
      { id: 'demo-folder-q4', name: 'Q4 objection drills', createdAt: at(20) },
      { id: 'demo-folder-empty', name: 'Spring open houses', createdAt: at(30) },
    ],
    chats: [
      chat('demo-1', '412 Oak St, 3 bed ranch with new roof and a very long title that truncates', at(0, 1), {
        turns: [demoBriefTurn(at(0, 1))],
      }),
      chat('demo-2', 'Pricing pushback on the Maple condo', at(0, 3), { pinned: true, pinnedAt: at(0, 2) }),
      chat('demo-3', 'Buyer already has an agent', at(1, 2)),
      chat('demo-4', '18 Birch Ln walkthrough notes', at(3), { folderId: 'demo-folder-oak' }),
      chat('demo-5', 'HOA fee questions', at(5)),
      chat('demo-6', 'Inspection worry drill', at(12), { folderId: 'demo-folder-q4' }),
      chat('demo-7', 'Downtown loft price check', at(18)),
      chat('demo-8', 'Lakeview colonial, first pass', at(45)),
      { ...chat('demo-9', 'Untitled draft', at(0)), turns: [] },
    ],
    activeChatId: 'demo-1',
  };
}
