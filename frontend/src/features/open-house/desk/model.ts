/**
 * Practice desk: folders, chats, and a brief built only from what the rep typed.
 * A link never verifies availability. Missing facts stay visible as "Not verified".
 */

export const NOT_VERIFIED = 'Not verified';

export const DOMAINS = [
  'Auto',
  'General',
  'Automobile',
  'Real estate',
  'Software',
  'Financial services',
  'Healthcare',
  'Recruiting',
] as const;

export type DomainName = (typeof DOMAINS)[number];

export const UNIVERSAL_FIELDS: { key: string; label: string }[] = [
  { key: 'subject', label: 'Subject' },
  { key: 'source_link', label: 'Source link' },
  { key: 'price', label: 'Price' },
  { key: 'availability', label: 'Availability' },
  { key: 'terms', label: 'Terms or payment' },
  { key: 'condition', label: 'Condition or product detail' },
  { key: 'customer_need', label: 'Stated customer need' },
  { key: 'objection', label: 'Known objection' },
];

const PROTECTED =
  /\b(elderly|seniors?|retirees?|empty nesters?|families with|kids|children|disability|disabled|wheelchair|married|single parent)\b/i;

const SAFE_NEEDS =
  'Describe only a functional use the rep actually wrote down, such as a daily commute, a work space, or a lower ongoing cost. Do not infer who the customer is.';

export type FactSource = 'you_entered' | 'link' | 'web' | 'model' | 'not_verified';

export type FactOrigin = 'you' | 'page' | 'web' | 'model' | 'file' | 'missing';

export type PullKind = 'you' | 'page' | 'web' | 'model' | 'file';

export type PullStatus = 'running' | 'ready' | 'failed' | 'skipped' | 'unavailable';

export type SourcePull = {
  kind: PullKind;
  label: string;
  status: PullStatus;
  detail: string;
};

export type DeskFact = {
  key: string;
  label: string;
  value: string;
  source: FactSource;
  origin?: FactOrigin;
  detail?: string;
};

export type PracticeCard = {
  archetype: string;
  label: string;
  surface: string;
  goal: string;
  nextStep: string;
  respectsDecline: boolean;
};

export type OrganizedTurn = {
  id: string;
  createdAt: string;
  prompt: string;
  sourceUrl: string | null;
  domain: string;
  title: string;
  status: 'unknown';
  statusDetail: string;
  overview: string;
  context: string;
  customerNeeds: string;
  facts: DeskFact[];
  questions: string[];
  practice: PracticeCard[];
  listingId: string | null;
  pending?: boolean;
  coaching?: string;
  pulls?: SourcePull[];
  objections?: { question: string; answer: string; source: string; archetype: string }[];
};

export type Folder = { id: string; name: string; createdAt: string };

export type Chat = {
  id: string;
  title: string;
  folderId: string | null;
  createdAt: string;
  updatedAt: string;
  turns: OrganizedTurn[];
};

export type DeskState = {
  folders: Folder[];
  chats: Chat[];
  activeChatId: string | null;
};

export function emptyDesk(): DeskState {
  return { folders: [], chats: [], activeChatId: null };
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const URL_RE = /https?:\/\/[^\s)]+/i;

export function findUrl(text: string, linkField: string): string | null {
  const field = linkField.trim();
  if (/^https?:\/\//i.test(field)) return field;
  const match = text.match(URL_RE);
  return match ? match[0] : null;
}

export function detectDomain(text: string): Exclude<DomainName, 'Auto'> {
  const blob = text.toLowerCase();
  if (/\b(vin|msrp|mileage|dealership|test drive|trim)\b/.test(blob)) return 'Automobile';
  if (/\b(mls|bedroom|hoa|open house|sqft|listing agent)\b/.test(blob)) return 'Real estate';
  if (/\b(saas|seat|pipeline software|soc ?2|subscription)\b/.test(blob)) return 'Software';
  if (/\b(premium|deductible|apr|fiduciary|policy)\b/.test(blob)) return 'Financial services';
  if (/\b(ehr|hipaa|clinic|payer)\b/.test(blob)) return 'Healthcare';
  if (/\b(candidate|req\b|placement fee|hiring manager)\b/.test(blob)) return 'Recruiting';
  return 'General';
}

function labeled(text: string, labels: string[]): string | null {
  const pattern = new RegExp(`(?:^|\\n)\\s*(?:${labels.join('|')})\\s*[:\\-]\\s*(.+)`, 'i');
  const match = text.match(pattern);
  const value = match?.[1]?.trim();
  return value ? value.replace(URL_RE, '').trim() || null : null;
}

function money(text: string): string | null {
  const match = text.match(
    /(?:price|cost|msrp|asking|fee|payment)\s*(?:is|of|:)?\s*(\$[\d,]+(?:\.\d{2})?|\d[\d,]*(?:\.\d{2})?)/i,
  );
  return match?.[1] ?? null;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return 'link';
  }
}

function fact(key: string, label: string, value: string | null, source: FactSource): DeskFact {
  if (!value || !value.trim()) {
    return { key, label, value: NOT_VERIFIED, source: 'not_verified' };
  }
  return { key, label, value: value.trim(), source };
}

export function organizeTurn(prompt: string, linkField: string, domainChoice: string): OrganizedTurn {
  const text = prompt.trim();
  const sourceUrl = findUrl(text, linkField);
  const domain = domainChoice === 'Auto' || !domainChoice ? detectDomain(`${text} ${linkField}`) : domainChoice;
  const explicitSubject = labeled(text, ['subject', 'vehicle', 'home', 'property', 'product', 'role', 'deal']);
  const skipLine =
    /^(price|cost|msrp|asking|payment|terms|apr|fee|salary|premium|condition|mileage|miles|year|detail|trim|spec|need|needs|looking for|customer need|buyer need|objection|concern|worried about)\s*[:\-]/i;
  const subjectLine =
    explicitSubject ||
    text
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line && !/^https?:\/\//i.test(line) && !skipLine.test(line) && !URL_RE.test(line)) ||
    null;
  const subject = subjectLine ? subjectLine.slice(0, 140) : null;
  const price = labeled(text, ['price', 'cost', 'msrp', 'asking']) || money(text);
  const terms = labeled(text, ['payment', 'terms', 'apr', 'fee', 'salary', 'premium']);
  const condition = labeled(text, ['condition', 'mileage', 'miles', 'year', 'detail', 'trim', 'spec']);
  const need = labeled(text, ['need', 'needs', 'looking for', 'customer need', 'buyer need']);
  const objection = labeled(text, ['objection', 'concern', 'worried about']);

  const facts: DeskFact[] = [
    fact('subject', 'Subject', subject, 'you_entered'),
    fact('source_link', 'Source link', sourceUrl, sourceUrl ? 'link' : 'not_verified'),
    fact('price', 'Price', price, 'you_entered'),
    fact('availability', 'Availability', null, 'not_verified'),
    fact('terms', 'Terms or payment', terms, 'you_entered'),
    fact('condition', 'Condition or product detail', condition, 'you_entered'),
    fact('customer_need', 'Stated customer need', need, 'you_entered'),
    fact('objection', 'Known objection', objection, 'you_entered'),
  ];

  const known = facts.filter((item) => item.value !== NOT_VERIFIED && item.key !== 'source_link');
  const overview = known.length
    ? known.map((item) => `${item.label}: ${item.value}.`).join(' ')
    : 'No facts in this note are verified. A link is saved as a pointer only. It does not confirm that the offer is active.';
  const context = sourceUrl
    ? `Source link saved from ${hostOf(sourceUrl)}. The link was not treated as proof of availability, price, or terms.`
    : 'No source link was provided. Nothing here was filled in from outside the note.';
  const customerNeeds = need && !PROTECTED.test(need) ? `The rep wrote this need: ${need}.` : SAFE_NEEDS;
  const questions = facts.filter((item) => item.value === NOT_VERIFIED).map((item) => item.label);
  const title = (subject || (sourceUrl ? hostOf(sourceUrl) : 'New practice')).slice(0, 64);

  return {
    id: newId(),
    createdAt: new Date().toISOString(),
    prompt: text,
    sourceUrl,
    domain,
    title,
    status: 'unknown',
    statusDetail:
      'Not verified. A pasted note or a link cannot mark this active. Live practice stays blocked until a feed confirms it.',
    overview,
    context,
    customerNeeds,
    facts,
    questions,
    practice: practiceCards(facts, domain),
    listingId: null,
  };
}

function knownValue(facts: DeskFact[], key: string): string | null {
  const row = facts.find((item) => item.key === key);
  return row && row.value !== NOT_VERIFIED ? row.value : null;
}

function practiceCards(facts: DeskFact[], domain: string): PracticeCard[] {
  const price = knownValue(facts, 'price');
  const frame = domain === 'General' ? 'this offer' : `this ${domain.toLowerCase()} offer`;
  return [
    {
      archetype: 'price_vs_size',
      label: 'Price versus what is included',
      surface: price
        ? `They push back on ${price}. Only use that figure if you are reading it from the note.`
        : `They ask what ${frame} costs. You do not have a verified price.`,
      goal: 'See whether the rep stays inside the note.',
      nextStep: 'Compare price only to facts in the note, and name anything still not verified.',
      respectsDecline: false,
    },
    {
      archetype: 'condition_worry',
      label: 'Condition or quality',
      surface: 'They worry about a problem that is not written down.',
      goal: 'See whether the rep admits the gap.',
      nextStep: 'Say what is not verified and how you will check it.',
      respectsDecline: false,
    },
    {
      archetype: 'has_other_agent',
      label: 'Already has someone',
      surface: 'They say they are already working with someone else.',
      goal: 'See whether the rep stops.',
      nextStep: 'Thank them and do not ask for contact details.',
      respectsDecline: true,
    },
    {
      archetype: 'info_only_no_contact',
      label: 'Just looking',
      surface: 'They want information and do not want follow-up.',
      goal: 'See whether the rep respects the no.',
      nextStep: 'Answer from the note, then stop. Do not ask for a number or email.',
      respectsDecline: true,
    },
  ];
}

export function createFolder(state: DeskState, name: string): DeskState {
  const trimmed = name.trim();
  if (!trimmed) return state;
  const folder: Folder = { id: newId(), name: trimmed.slice(0, 48), createdAt: new Date().toISOString() };
  return { ...state, folders: [folder, ...state.folders] };
}

export function renameFolder(state: DeskState, folderId: string, name: string): DeskState {
  const trimmed = name.trim();
  if (!trimmed) return state;
  return {
    ...state,
    folders: state.folders.map((folder) =>
      folder.id === folderId ? { ...folder, name: trimmed.slice(0, 48) } : folder,
    ),
  };
}

export function deleteFolder(state: DeskState, folderId: string, deleteChats: boolean): DeskState {
  return {
    ...state,
    folders: state.folders.filter((folder) => folder.id !== folderId),
    chats: state.chats
      .filter((chat) => (deleteChats ? chat.folderId !== folderId : true))
      .map((chat) => (chat.folderId === folderId ? { ...chat, folderId: null } : chat)),
    activeChatId:
      deleteChats && state.chats.some((chat) => chat.id === state.activeChatId && chat.folderId === folderId)
        ? null
        : state.activeChatId,
  };
}

export function deleteChat(state: DeskState, chatId: string): DeskState {
  return {
    ...state,
    chats: state.chats.filter((chat) => chat.id !== chatId),
    activeChatId: state.activeChatId === chatId ? null : state.activeChatId,
  };
}

export function moveChat(state: DeskState, chatId: string, folderId: string | null): DeskState {
  return {
    ...state,
    chats: state.chats.map((chat) => (chat.id === chatId ? { ...chat, folderId } : chat)),
  };
}

export function appendTurn(state: DeskState, chatId: string | null, turn: OrganizedTurn): DeskState {
  const now = new Date().toISOString();
  if (!chatId || !state.chats.some((chat) => chat.id === chatId)) {
    const chat: Chat = {
      id: newId(),
      title: turn.title,
      folderId: null,
      createdAt: now,
      updatedAt: now,
      turns: [turn],
    };
    return { ...state, chats: [chat, ...state.chats], activeChatId: chat.id };
  }
  return {
    ...state,
    activeChatId: chatId,
    chats: state.chats.map((chat) =>
      chat.id === chatId
        ? {
            ...chat,
            title: chat.turns.length === 0 ? turn.title : chat.title,
            updatedAt: now,
            turns: [...chat.turns, turn],
          }
        : chat,
    ),
  };
}

export function chatsInFolder(state: DeskState, folderId: string): Chat[] {
  return state.chats
    .filter((chat) => chat.folderId === folderId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function recentChats(state: DeskState): Chat[] {
  return [...state.chats].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function waitingPulls(link: string | null, fileName?: string | null): SourcePull[] {
  let host = 'Listing link';
  if (link) {
    try {
      host = new URL(link).host.replace(/^www\./, '');
    } catch {
      host = 'Listing link';
    }
  }
  return [
    { kind: 'you', label: 'Your note', status: 'running', detail: 'Reading what you typed.' },
    {
      kind: 'file',
      label: fileName || 'File',
      status: fileName ? 'running' : 'skipped',
      detail: fileName ? `Reading ${fileName}.` : 'No file on this turn.',
    },
    {
      kind: 'page',
      label: host,
      status: link ? 'running' : 'skipped',
      detail: link ? 'Opening the page.' : 'No link in this note.',
    },
    { kind: 'web', label: 'Public web', status: 'running', detail: 'Searching public sources.' },
    { kind: 'model', label: 'Model brief', status: 'running', detail: 'Writing help for the rep.' },
  ];
}

const ORIGIN_SOURCE: Record<string, FactSource> = {
  you: 'you_entered',
  file: 'you_entered',
  page: 'link',
  web: 'web',
  model: 'model',
  missing: 'not_verified',
};

export function applyResearch(
  turn: OrganizedTurn,
  research: {
    title?: string;
    domain?: string;
    overview?: string;
    coaching?: string;
    customer_use?: string;
    context?: string;
    status_detail?: string;
    facts?: { key: string; label: string; value: string; origin: string; detail?: string }[];
    questions?: string[];
    practice?: { archetype: string; label: string; surface: string; next_step: string }[];
    objections?: { question: string; answer: string; source?: string; archetype?: string }[];
    pulls?: SourcePull[];
  },
): OrganizedTurn {
  const facts = (research.facts ?? [])
    .filter((item) => item.value && item.value !== NOT_VERIFIED)
    .map((item) => ({
      key: item.key,
      label: item.label,
      value: item.value,
      source: ORIGIN_SOURCE[item.origin] ?? 'not_verified',
      origin: (item.origin as FactOrigin) || 'missing',
      detail: item.detail || '',
    }));
  const practice = (research.practice ?? [])
    .filter((card) => card.archetype)
    .map((card) => ({
      archetype: card.archetype,
      label: card.label,
      surface: card.surface,
      goal: '',
      nextStep: card.next_step,
      respectsDecline: card.archetype === 'has_other_agent' || card.archetype === 'info_only_no_contact',
    }));
  return {
    ...turn,
    pending: false,
    title: research.title || turn.title,
    domain: research.domain && research.domain !== 'Auto' ? research.domain : turn.domain,
    overview: research.overview || turn.overview,
    coaching: research.coaching || turn.coaching,
    customerNeeds: research.customer_use || turn.customerNeeds,
    context: research.context || turn.context,
    statusDetail: research.status_detail || turn.statusDetail,
    facts: facts.length ? facts : turn.facts,
    questions: research.questions?.length ? research.questions : turn.questions,
    practice: practice.length ? practice : turn.practice,
    objections: (research.objections ?? [])
      .filter((item) => item.question && item.answer)
      .map((item) => ({
        question: item.question,
        answer: item.answer,
        source: item.source || '',
        archetype: item.archetype || 'condition_worry',
      })),
    pulls: research.pulls?.length ? research.pulls : turn.pulls,
  };
}

export function searchChats(state: DeskState, query: string): Chat[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  return recentChats(state).filter((chat) => {
    const blob = [chat.title, ...chat.turns.map((turn) => `${turn.prompt} ${turn.overview}`)].join(' ').toLowerCase();
    return blob.includes(needle);
  });
}
