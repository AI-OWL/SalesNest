'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowUp,
  BadgeDollarSign,
  Car,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  CircleHelp,
  Globe,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  HeartPulse,
  History,
  Home,
  Inbox,
  Landmark,
  Laptop,
  Library,
  Link2,
  ListChecks,
  Loader2,
  Maximize2,
  MessageCircleWarning,
  MessageSquare,
  Mic,
  MoreHorizontal,
  PanelRight,
  Minimize2,
  Pencil,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Tag,
  Trash2,
  UserRound,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { createListing, extractDeskFile, researchDesk, startPractice } from '@/features/open-house/api';
import {
  DOMAINS,
  NOT_VERIFIED,
  appendTurn,
  applyResearch,
  chatsInFolder,
  createFolder,
  deleteChat,
  deleteFolder,
  emptyDesk,
  findUrl,
  moveChat,
  organizeTurn,
  recentChats,
  renameFolder,
  searchChats,
  waitingPulls,
  type Chat,
  type DeskFact,
  type DeskState,
  type FactOrigin,
  type OrganizedTurn,
  type PracticeCard,
  type SourcePull,
} from '@/features/open-house/desk/model';
import { loadDesk, saveDesk } from '@/features/open-house/desk/storage';

type SpeechRec = {
  continuous: boolean;
  interimResults: boolean;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
};

type SideTab = 'library' | 'facts' | 'questions' | 'practice' | 'history';

const TABS: { id: SideTab; label: string; icon: LucideIcon }[] = [
  { id: 'library', label: 'Library', icon: Library },
  { id: 'facts', label: 'Facts', icon: ListChecks },
  { id: 'questions', label: 'Verify', icon: CircleHelp },
  { id: 'practice', label: 'Practice', icon: Mic },
  { id: 'history', label: 'History', icon: History },
];

const DOMAIN_ICONS: Record<string, LucideIcon> = {
  Auto: Sparkles,
  General: Sparkles,
  Automobile: Car,
  'Real estate': Home,
  Software: Laptop,
  'Financial services': Landmark,
  Healthcare: HeartPulse,
  Recruiting: Users,
};

const FACT_ICONS: Record<string, LucideIcon> = {
  subject: Tag,
  source_link: Link2,
  price: BadgeDollarSign,
  availability: CircleDashed,
  terms: Receipt,
  condition: Wrench,
  customer_need: UserRound,
  objection: MessageCircleWarning,
};

export function PracticeDesk() {
  const router = useRouter();
  const [desk, setDesk] = useState<DeskState>(emptyDesk);
  const [ready, setReady] = useState(false);
  const [sideOpen, setSideOpen] = useState(true);
  const [sideWide, setSideWide] = useState(false);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [link, setLink] = useState('');
  const [attachment, setAttachment] = useState<{ name: string; text: string } | null>(null);
  const [listening, setListening] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const listenRef = useRef<{ stop: () => void } | null>(null);
  const [domain, setDomain] = useState<string>('Auto');
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});
  const [folderName, setFolderName] = useState('');
  const [addingFolder, setAddingFolder] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [menu, setMenu] = useState<string | null>(null);
  const [sideTab, setSideTab] = useState<SideTab>('library');
  const [focusTurnId, setFocusTurnId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [confirm, setConfirm] = useState<null | { label: string; run: (current: DeskState) => DeskState }>(null);

  useEffect(() => {
    setDesk(loadDesk());
    setReady(true);
    if (!window.matchMedia('(min-width: 768px)').matches) setSideOpen(false);
  }, []);

  useEffect(() => {
    if (ready) saveDesk(desk);
  }, [desk, ready]);

  const active = desk.chats.find((chat) => chat.id === desk.activeChatId) ?? null;
  const focus =
    active?.turns.find((turn) => turn.id === focusTurnId) ?? active?.turns[active.turns.length - 1] ?? null;
  const results = searchChats(desk, query);
  const recents = recentChats(desk).filter((chat) => !chat.folderId);
  const folderChats = useMemo(
    () => desk.folders.map((folder) => ({ folder, chats: chatsInFolder(desk, folder.id) })),
    [desk],
  );
  const DomainIcon = DOMAIN_ICONS[domain] ?? Sparkles;

  function apply(change: (current: DeskState) => DeskState) {
    setDesk(change);
    setMenu(null);
    setConfirm(null);
  }

  function startNewChat() {
    setDesk({ ...desk, activeChatId: null });
    setFocusTurnId(null);
    setDraft('');
    setLink('');
    setSideTab('library');
    setSideOpen(true);
    setMenu(null);
  }

  function openChat(chat: Chat) {
    setDesk({ ...desk, activeChatId: chat.id });
    setFocusTurnId(chat.turns[chat.turns.length - 1]?.id ?? null);
    setSideTab('facts');
    setSideOpen(true);
    setMenu(null);
  }

  function patchTurn(id: string, change: (turn: OrganizedTurn) => OrganizedTurn) {
    setDesk((current) => ({
      ...current,
      chats: current.chats.map((chat) => {
        if (!chat.turns.some((item) => item.id === id)) return chat;
        const turns = chat.turns.map((item) => (item.id === id ? change(item) : item));
        const updated = turns.find((item) => item.id === id);
        return {
          ...chat,
          title: chat.turns[0]?.id === id && updated ? updated.title : chat.title,
          turns,
        };
      }),
    }));
  }

  function askDelete(label: string, run: (current: DeskState) => DeskState) {
    setConfirm({ label, run });
  }

  function toggleMic() {
    if (listening) {
      listenRef.current?.stop();
      setListening(false);
      return;
    }
    const Speech = (window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec })
      .SpeechRecognition
      || (window as unknown as { webkitSpeechRecognition?: new () => SpeechRec }).webkitSpeechRecognition;
    if (!Speech) {
      setError('Voice typing is not available in this browser.');
      return;
    }
    const rec = new Speech();
    const startedWith = draft.trim();
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      const said = Array.from(event.results)
        .map((result) => result[0]?.transcript || '')
        .join(' ')
        .trim();
      setDraft([startedWith, said].filter(Boolean).join(' '));
    };
    rec.onend = () => setListening(false);
    listenRef.current = rec;
    rec.start();
    setListening(true);
  }

  async function onPickFile(file: File | null) {
    if (!file) return;
    setError(null);
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.csv') || file.type.startsWith('text/')) {
      const text = await file.text();
      setAttachment({ name: file.name, text: text.slice(0, 12_000) });
      return;
    }
    try {
      const extracted = await extractDeskFile(file);
      setAttachment({ name: extracted.file_name || file.name, text: extracted.text });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that file.');
    }
  }

  async function send() {
    const prompt = draft.trim();
    const source = findUrl(prompt, link.trim()) || '';
    if (!prompt && !source && !attachment?.text) return;
    setSending(true);
    setError(null);
    const shown = [prompt, attachment ? `File: ${attachment.name}` : ''].filter(Boolean).join('\n');
    const turn = {
      ...organizeTurn(shown || source, source, domain),
      pending: true,
      pulls: waitingPulls(source || null, attachment?.name),
    };
    const next = appendTurn(desk, desk.activeChatId, turn);
    setDesk(next);
    setFocusTurnId(turn.id);
    setDraft('');
    setLink('');
    const fileText = attachment?.text || '';
    const fileName = attachment?.name || '';
    setAttachment(null);
    setSideOpen(true);
    setSideTab('facts');
    void researchDesk({ prompt, link: source, domain, file_text: fileText, file_name: fileName })
      .then((research) => {
        patchTurn(turn.id, (item) => applyResearch(item, research));
      })
      .catch(() => {
        patchTurn(turn.id, (item) => ({
          ...item,
          pending: false,
          pulls: (item.pulls ?? []).map((pull) =>
            pull.status === 'running'
              ? { ...pull, status: 'failed' as const, detail: 'This source did not finish. Your note is still here.' }
              : pull,
          ),
        }));
      })
      .finally(() => setSending(false));
    void createListing({
      address: turn.title || 'Untitled source',
      feed_source: turn.domain,
    })
      .then((verified) => {
        setDesk((current) => ({
          ...current,
          chats: current.chats.map((chat) => ({
            ...chat,
            turns: chat.turns.map((item) =>
              item.id === turn.id
                ? {
                    ...item,
                    listingId: verified.listing.id,
                    statusDetail: verified.action_required || item.statusDetail,
                  }
                : item,
            ),
          })),
        }));
      })
      .catch(() => undefined);
  }

  async function beginPractice(card: PracticeCard) {
    if (!focus) return;
    setError(null);
    try {
      let listingId = focus.listingId;
      if (!listingId) {
        const verified = await createListing({
          address: focus.title || 'Untitled source',
          feed_source: focus.domain,
        });
        listingId = verified.listing.id;
      }
      const session = await startPractice(listingId, card.archetype, 'live_open_house');
      if (session.mode_label) setError(session.mode_label);
      router.push(session.training_path);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The voice room did not open. The brief on this page is still saved.');
    }
  }

  return (
    <div className="relative flex h-full min-h-0 w-full flex-1 overflow-hidden bg-[var(--bg)] text-[color:var(--t1)]">
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 px-6 py-4 sm:px-10 lg:px-14">
          <h1 className="truncate text-sm font-medium">{active?.title || 'New chat'}</h1>
          {!sideOpen ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-sm text-[color:var(--t2)]"
              onClick={() => setSideOpen(true)}
            >
              <PanelRight className="h-4 w-4" aria-hidden />
              Open sidebar
            </button>
          ) : null}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6 sm:px-10 lg:px-14">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-14">
            {!active || active.turns.length === 0 ? (
              <div className="flex flex-col items-center pt-24 text-center">
                <Sparkles className="h-6 w-6 text-[color:var(--t3)]" aria-hidden />
                <h2 className="mt-3 text-2xl font-semibold">What should this practice be about?</h2>
                <p className="mt-2 max-w-md text-sm text-[color:var(--t2)]">
                  Write the offer, paste a listing link, or add a file. The desk reads what you give it, opens the link, and checks public sources, then lays out answers and voice practice. Every line shows where it came from.
                </p>
              </div>
            ) : (
              active.turns.map((turn) => (
                <OrganizedTurnView
                  key={turn.id}
                  turn={turn}
                  selected={focus?.id === turn.id}
                  onSelect={() => {
                    setFocusTurnId(turn.id);
                    setSideOpen(true);
                    setSideTab('facts');
                  }}
                  onPractice={(card) => void beginPractice(card)}
                />
              ))
            )}
            {error ? (
              <p className="flex items-start gap-2 text-sm text-[color:var(--t2)]">
                <CircleHelp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                {error}
              </p>
            ) : null}
          </div>
        </div>

        <form
          className="px-6 pb-5 sm:px-10 lg:px-14"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 rounded-[28px] bg-[var(--s1)] px-4 py-4 sm:px-5">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
              rows={3}
              placeholder="Paste a listing link, or describe the offer"
              className="max-h-48 min-h-[4.5rem] w-full resize-none bg-transparent px-2 py-1 text-[15px] leading-relaxed outline-none"
            />
            {attachment ? (
              <p className="flex items-center gap-2 px-2 text-xs text-[color:var(--t2)]">
                <span className="truncate">{attachment.name}</span>
                <button type="button" className="text-[color:var(--t3)]" onClick={() => setAttachment(null)} aria-label="Remove file">
                  <X className="h-3.5 w-3.5" />
                </button>
              </p>
            ) : null}
            <div className="flex items-center gap-2 px-1">
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.docx,.txt,.md,.csv,text/plain"
                className="hidden"
                onChange={(event) => {
                  void onPickFile(event.target.files?.[0] ?? null);
                  event.target.value = '';
                }}
              />
              <button
                type="button"
                aria-label="Add a file"
                title="Add a file"
                onClick={() => fileRef.current?.click()}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[color:var(--t2)] hover:bg-[var(--s2)]"
              >
                <Plus className="h-5 w-5" />
              </button>
              <label className="ml-1 inline-flex items-center gap-1 text-xs text-[color:var(--t3)]">
                <DomainIcon className="h-3.5 w-3.5" aria-hidden />
                <span className="sr-only">Field</span>
                <select
                  value={domain}
                  onChange={(event) => setDomain(event.target.value)}
                  className="max-w-[8rem] cursor-pointer bg-transparent outline-none"
                >
                  {DOMAINS.map((item) => (
                    <option key={item} value={item}>
                      {item === 'Auto' ? 'Any field' : item}
                    </option>
                  ))}
                </select>
              </label>
              <span className="flex-1" />
              <button
                type="button"
                aria-label={listening ? 'Stop voice typing' : 'Voice typing'}
                title={listening ? 'Stop voice typing' : 'Voice typing'}
                onClick={toggleMic}
                className={cn(
                  'inline-flex h-9 w-9 items-center justify-center rounded-full',
                  listening ? 'bg-[var(--blue)] text-white' : 'text-[color:var(--t2)] hover:bg-[var(--s2)]',
                )}
              >
                <Mic className="h-4 w-4" />
              </button>
              <button
                type="submit"
                disabled={sending || (!draft.trim() && !link.trim() && !attachment)}
                aria-label={sending ? 'Building brief' : 'Send'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--blue)] text-white disabled:opacity-40"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </div>
          </div>
        </form>
      </section>

      {sideOpen ? (
        <button
          type="button"
          aria-label="Close sidebar"
          className="absolute inset-0 z-20 bg-black/40 md:hidden"
          onClick={() => setSideOpen(false)}
        />
      ) : null}

      {sideOpen ? (
        <aside
          className={cn(
            'absolute inset-y-0 right-0 z-30 flex shrink-0 flex-col bg-[var(--s1)] md:static md:border-l md:border-[color:var(--line)]',
            sideWide ? 'w-[min(100%,40rem)]' : 'w-[min(100%,24rem)]',
          )}
        >
          <div className="flex items-center gap-1 px-3 py-3">
            <IconButton label="New chat" onClick={startNewChat}>
              <Plus className="h-4 w-4" />
            </IconButton>
            <IconButton label={sideWide ? 'Narrow sidebar' : 'Expand sidebar'} onClick={() => setSideWide((current) => !current)}>
              {sideWide ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </IconButton>
            <p className="min-w-0 flex-1 truncate px-1 text-sm font-medium">
              {sideTab === 'library' ? 'Library' : focus?.title || 'Details'}
            </p>
            <IconButton label="Close sidebar" onClick={() => setSideOpen(false)}>
              <X className="h-4 w-4" />
            </IconButton>
          </div>

          <div className="flex gap-1 overflow-x-auto px-2 pb-2" role="tablist" aria-label="Practice desk">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = sideTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setSideTab(tab.id)}
                  className={cn(
                    'flex shrink-0 flex-col items-center gap-1 px-2.5 py-1.5 text-[11px]',
                    selected ? 'text-[color:var(--t1)]' : 'text-[color:var(--t3)]',
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {tab.label}
                  <span className={cn('h-0.5 w-4 rounded-full', selected ? 'bg-[var(--blue)]' : 'bg-transparent')} />
                </button>
              );
            })}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 text-sm">
            {sideTab === 'library' ? (
              <LibraryPane
                query={query}
                onQuery={setQuery}
                results={results}
                folders={folderChats}
                recents={recents}
                activeChatId={desk.activeChatId}
                openFolders={openFolders}
                onToggleFolder={(id) => setOpenFolders((current) => ({ ...current, [id]: !current[id] }))}
                addingFolder={addingFolder}
                onStartFolder={() => setAddingFolder(true)}
                folderName={folderName}
                onFolderName={setFolderName}
                onCreateFolder={() => {
                  apply((current) => createFolder(current, folderName));
                  setFolderName('');
                  setAddingFolder(false);
                }}
                onCancelFolder={() => {
                  setAddingFolder(false);
                  setFolderName('');
                }}
                renamingId={renamingId}
                renameValue={renameValue}
                onRenameValue={setRenameValue}
                onStartRename={(id, name) => {
                  setRenamingId(id);
                  setRenameValue(name);
                  setMenu(null);
                }}
                onRename={(id) => {
                  apply((current) => renameFolder(current, id, renameValue));
                  setRenamingId(null);
                }}
                menu={menu}
                onMenu={(id) => setMenu(menu === id ? null : id)}
                allFolders={desk.folders}
                onOpen={openChat}
                onMove={(chatId, folderId) => apply((current) => moveChat(current, chatId, folderId))}
                onDeleteChat={(chat) =>
                  askDelete(`Delete “${chat.title}”?`, (current) => deleteChat(current, chat.id))
                }
                onDeleteFolderKeep={(folder) =>
                  askDelete(`Delete “${folder.name}” and keep its chats in Recents?`, (current) =>
                    deleteFolder(current, folder.id, false),
                  )
                }
                onDeleteFolderAll={(folder) =>
                  askDelete(`Delete “${folder.name}” and every chat inside it?`, (current) =>
                    deleteFolder(current, folder.id, true),
                  )
                }
              />
            ) : null}

            {sideTab !== 'library' && !focus ? (
              <p className="flex items-start gap-2 px-1 py-2 text-[color:var(--t3)]">
                <MessageSquare className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                Send a note to open its facts, gaps, practice, and history.
              </p>
            ) : null}

            {focus && sideTab === 'facts' ? (
              <div className="px-2 py-3">
                {focus.pending ? <PullRow pulls={focus.pulls ?? []} /> : <FactList facts={focus.facts} />}
              </div>
            ) : null}

            {focus && sideTab === 'questions' ? (
              <ul className="flex flex-col gap-5 px-2 py-3">
                {focus.questions.map((item) => (
                  <li key={item} className="flex items-start gap-3 leading-relaxed">
                    <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                    <span>
                      {item}
                      <span className="ml-2 text-xs text-[color:var(--t3)]">{NOT_VERIFIED}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}

            {focus && sideTab === 'practice' ? (
              <ul className="flex flex-col gap-8 px-2 py-3">
                {(focus.objections ?? []).map((item) => (
                  <li key={item.question}>
                    <p className="text-sm font-medium leading-relaxed">{item.question}</p>
                    <p className="mt-2 text-sm leading-7 text-[color:var(--t2)]">{item.answer}</p>
                    {item.source ? <p className="mt-2 text-xs text-[color:var(--t3)]">{item.source}</p> : null}
                  </li>
                ))}
                {focus.practice.map((card) => (
                  <li key={card.archetype} className="pt-2">
                    <p className="flex items-center gap-2 font-medium">
                      <Mic className="h-4 w-4 text-[color:var(--blue)]" aria-hidden />
                      {card.label}
                    </p>
                    <p className="mt-3 text-sm leading-7 text-[color:var(--t2)]">{card.surface}</p>
                    <p className="mt-2 text-sm leading-7 text-[color:var(--t2)]">{card.nextStep}</p>
                    <button
                      type="button"
                      className="mt-3 inline-flex items-center gap-1.5 text-xs text-[color:var(--blue)]"
                      onClick={() => void beginPractice(card)}
                    >
                      <Mic className="h-3.5 w-3.5" aria-hidden />
                      Practice this call
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {focus && sideTab === 'history' && active ? (
              <ul className="flex flex-col">
                {active.turns.map((turn, index) => (
                  <li key={turn.id}>
                    <button
                      type="button"
                      className={cn(
                        'flex w-full items-start gap-2 rounded-lg px-1 py-2 text-left hover:bg-[var(--s2)]',
                        focus.id === turn.id && 'bg-[var(--s2)]',
                      )}
                      onClick={() => setFocusTurnId(turn.id)}
                    >
                      <History className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                      <span className="min-w-0">
                        <span className="block truncate">{turn.title}</span>
                        <span className="block text-xs text-[color:var(--t3)]">
                          {index + 1} · {new Date(turn.createdAt).toLocaleString()}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          {confirm ? (
            <div className="px-3 py-3 text-xs">
              <p>{confirm.label}</p>
              <div className="mt-2 flex gap-3">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 font-medium"
                  onClick={() => {
                    const run = confirm.run;
                    setDesk((current) => run(current));
                    setMenu(null);
                    setConfirm(null);
                  }}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden />
                  Confirm
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-[color:var(--t2)]"
                  onClick={() => setConfirm(null)}
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                  Cancel
                </button>
              </div>
            </div>
          ) : null}
        </aside>
      ) : null}
    </div>
  );
}

function LibraryPane({
  query,
  onQuery,
  results,
  folders,
  recents,
  activeChatId,
  openFolders,
  onToggleFolder,
  addingFolder,
  onStartFolder,
  folderName,
  onFolderName,
  onCreateFolder,
  onCancelFolder,
  renamingId,
  renameValue,
  onRenameValue,
  onStartRename,
  onRename,
  menu,
  onMenu,
  allFolders,
  onOpen,
  onMove,
  onDeleteChat,
  onDeleteFolderKeep,
  onDeleteFolderAll,
}: {
  query: string;
  onQuery: (value: string) => void;
  results: Chat[];
  folders: { folder: { id: string; name: string }; chats: Chat[] }[];
  recents: Chat[];
  activeChatId: string | null;
  openFolders: Record<string, boolean>;
  onToggleFolder: (id: string) => void;
  addingFolder: boolean;
  onStartFolder: () => void;
  folderName: string;
  onFolderName: (value: string) => void;
  onCreateFolder: () => void;
  onCancelFolder: () => void;
  renamingId: string | null;
  renameValue: string;
  onRenameValue: (value: string) => void;
  onStartRename: (id: string, name: string) => void;
  onRename: (id: string) => void;
  menu: string | null;
  onMenu: (id: string) => void;
  allFolders: { id: string; name: string }[];
  onOpen: (chat: Chat) => void;
  onMove: (chatId: string, folderId: string | null) => void;
  onDeleteChat: (chat: Chat) => void;
  onDeleteFolderKeep: (folder: { id: string; name: string }) => void;
  onDeleteFolderAll: (folder: { id: string; name: string }) => void;
}) {
  return (
    <div>
      <label className="mb-3 flex items-center gap-2 px-1 text-[color:var(--t3)]">
        <Search className="h-4 w-4 shrink-0" aria-hidden />
        <span className="sr-only">Search chats</span>
        <input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Search chats"
          className="w-full bg-transparent text-sm text-[color:var(--t1)] outline-none"
        />
      </label>

      {query.trim() ? (
        <Section title="Search" icon={Search}>
          {results.length === 0 ? <Empty>No chats match.</Empty> : null}
          {results.map((chat) => (
            <ChatRow key={chat.id} chat={chat} active={chat.id === activeChatId} onOpen={() => onOpen(chat)} />
          ))}
        </Section>
      ) : null}

      <Section
        title="Folders"
        icon={Folder}
        action={
          <IconButton label="New folder" onClick={onStartFolder}>
            <FolderPlus className="h-4 w-4" />
          </IconButton>
        }
      >
        {addingFolder ? (
          <form
            className="mb-2 flex items-center gap-2 px-1"
            onSubmit={(event) => {
              event.preventDefault();
              onCreateFolder();
            }}
          >
            <FolderPlus className="h-4 w-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
            <input
              autoFocus
              value={folderName}
              onChange={(event) => onFolderName(event.target.value)}
              placeholder="Folder name"
              aria-label="Folder name"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
            <IconButton label="Add folder" onClick={onCreateFolder}>
              <Check className="h-4 w-4" />
            </IconButton>
            <IconButton label="Cancel new folder" onClick={onCancelFolder}>
              <X className="h-4 w-4" />
            </IconButton>
          </form>
        ) : null}
        {folders.length === 0 ? <Empty>Create a folder, then move a chat into it.</Empty> : null}
        {folders.map(({ folder, chats }) => {
          const open = Boolean(openFolders[folder.id]);
          const FolderIcon = open ? FolderOpen : Folder;
          return (
            <div key={folder.id} className="mb-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-1.5 text-left hover:bg-[var(--s2)]"
                  onClick={() => onToggleFolder(folder.id)}
                >
                  {open ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                  )}
                  <FolderIcon className="h-4 w-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                  {renamingId === folder.id ? null : <span className="truncate">{folder.name}</span>}
                </button>
                <IconButton label={`Folder actions for ${folder.name}`} onClick={() => onMenu(folder.id)}>
                  <MoreHorizontal className="h-4 w-4" />
                </IconButton>
              </div>
              {renamingId === folder.id ? (
                <form
                  className="flex items-center gap-2 px-7"
                  onSubmit={(event) => {
                    event.preventDefault();
                    onRename(folder.id);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5 text-[color:var(--t3)]" aria-hidden />
                  <input
                    value={renameValue}
                    onChange={(event) => onRenameValue(event.target.value)}
                    aria-label="Rename folder"
                    className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                  />
                  <IconButton label="Save name" onClick={() => onRename(folder.id)}>
                    <Check className="h-4 w-4" />
                  </IconButton>
                </form>
              ) : null}
              {menu === folder.id ? (
                <div className="flex flex-col py-1 pl-7 text-xs text-[color:var(--t2)]">
                  <TextAction
                    icon={Pencil}
                    label="Rename"
                    onClick={() => onStartRename(folder.id, folder.name)}
                  />
                  <TextAction icon={Inbox} label="Delete folder, keep chats" onClick={() => onDeleteFolderKeep(folder)} />
                  <TextAction icon={Trash2} label="Delete folder and chats" onClick={() => onDeleteFolderAll(folder)} />
                </div>
              ) : null}
              {open
                ? chats.map((chat) => (
                    <div key={chat.id} className="pl-6">
                      <ChatRow
                        chat={chat}
                        active={chat.id === activeChatId}
                        onOpen={() => onOpen(chat)}
                        menuOpen={menu === chat.id}
                        onMenu={() => onMenu(chat.id)}
                        folders={allFolders}
                        onMove={(folderId) => onMove(chat.id, folderId)}
                        onDelete={() => onDeleteChat(chat)}
                      />
                    </div>
                  ))
                : null}
              {open && chats.length === 0 ? <Empty>This folder is empty.</Empty> : null}
            </div>
          );
        })}
      </Section>

      <Section title="Recents" icon={History}>
        {recents.length === 0 ? <Empty>Chats you have not filed show up here.</Empty> : null}
        {recents.map((chat) => (
          <ChatRow
            key={chat.id}
            chat={chat}
            active={chat.id === activeChatId}
            onOpen={() => onOpen(chat)}
            menuOpen={menu === chat.id}
            onMenu={() => onMenu(chat.id)}
            folders={allFolders}
            onMove={(folderId) => onMove(chat.id, folderId)}
            onDelete={() => onDeleteChat(chat)}
          />
        ))}
      </Section>
    </div>
  );
}

function OrganizedTurnView({
  turn,
  selected,
  onSelect,
  onPractice,
}: {
  turn: OrganizedTurn;
  selected: boolean;
  onSelect: () => void;
  onPractice: (card: PracticeCard) => void;
}) {
  const DomainIcon = DOMAIN_ICONS[turn.domain] ?? Sparkles;
  return (
    <div className={cn('flex flex-col gap-8', !selected && 'opacity-80')}>
      <div className="flex justify-end px-1">
        <div className="max-w-[85%] text-right text-sm leading-relaxed">
          <p className="whitespace-pre-wrap">{turn.prompt || 'Link only'}</p>
          {turn.sourceUrl ? (
            <p className="mt-2 flex items-center justify-end gap-1.5 break-all text-xs text-[color:var(--t3)]">
              <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {turn.sourceUrl}
            </p>
          ) : null}
        </div>
      </div>
      <article onClick={onSelect} className="px-1">
        <PullRow pulls={turn.pulls ?? []} />
        <p className="mt-6 flex items-center gap-2 text-xs text-[color:var(--t3)]">
          <DomainIcon className="h-3.5 w-3.5" aria-hidden />
          {turn.domain === 'General' || turn.domain === 'Auto' ? 'Any field' : turn.domain}
        </p>
        <h3 className="mt-2 text-xl font-semibold leading-snug">{turn.title}</h3>
        {turn.pending ? null : (
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[color:var(--t2)]">{turn.statusDetail}</p>
        )}
        {turn.pending ? null : (
          <div className="mt-8 flex max-w-2xl flex-col gap-12">
            <p className="text-[15px] leading-8 text-[color:var(--t1)]">{turn.overview}</p>
            {turn.coaching ? <p className="text-[15px] leading-8 text-[color:var(--t2)]">{turn.coaching}</p> : null}
            <section>
              <h4 className="text-base font-semibold">At a glance</h4>
              <FactList facts={turn.facts} />
            </section>
            {(turn.objections ?? []).length ? (
              <section className="flex flex-col gap-10">
                <h4 className="text-base font-semibold">Questions and answers</h4>
                {(turn.objections ?? []).map((item) => (
                  <div key={item.question}>
                    <p className="text-[15px] font-medium leading-7">{item.question}</p>
                    <p className="mt-3 text-[15px] leading-8 text-[color:var(--t2)]">{item.answer}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      {item.source ? <span className="text-xs text-[color:var(--t3)]">{item.source}</span> : null}
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 text-xs text-[color:var(--blue)]"
                        onClick={(event) => {
                          event.stopPropagation();
                          const card = turn.practice.find((entry) => entry.archetype === item.archetype) ?? turn.practice[0];
                          if (card) onPractice(card);
                        }}
                      >
                        <Mic className="h-3.5 w-3.5" aria-hidden />
                        Practice this
                      </button>
                    </div>
                  </div>
                ))}
              </section>
            ) : null}
            <section className="flex flex-col gap-10">
              <h4 className="text-base font-semibold">Voice practice</h4>
              {turn.practice.map((card) => (
                <div key={card.archetype}>
                  <p className="text-[15px] font-medium">{card.label}</p>
                  <p className="mt-3 text-[15px] leading-8 text-[color:var(--t2)]">{card.surface}</p>
                  <p className="mt-2 text-sm leading-7 text-[color:var(--t3)]">{card.nextStep}</p>
                  <button
                    type="button"
                    className="mt-4 inline-flex items-center gap-1.5 text-sm text-[color:var(--blue)]"
                    onClick={(event) => {
                      event.stopPropagation();
                      onPractice(card);
                    }}
                  >
                    <Mic className="h-4 w-4" aria-hidden />
                    Start voice call
                  </button>
                </div>
              ))}
            </section>
            {turn.questions.length ? (
              <section>
                <h4 className="text-base font-semibold">Still to confirm</h4>
                <ul className="mt-4 flex flex-col gap-3">
                  {turn.questions.map((item) => (
                    <li key={item} className="text-sm leading-7 text-[color:var(--t2)]">{item}</li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        )}
      </article>
    </div>
  );
}

const ORIGIN_STYLE: Record<FactOrigin | 'running', { text: string; chip: string; label: string }> = {
  you: { text: 'text-[color:var(--blue)]', chip: 'bg-[color:color-mix(in_oklab,var(--blue)_16%,transparent)] text-[color:var(--blue)]', label: 'Your note' },
  page: { text: 'text-emerald-500', chip: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400', label: 'Page' },
  web: { text: 'text-[color:var(--amber)]', chip: 'bg-[color:color-mix(in_oklab,var(--amber)_18%,transparent)] text-[color:var(--amber)]', label: 'Public web' },
  model: { text: 'text-violet-500', chip: 'bg-violet-500/15 text-violet-600 dark:text-violet-300', label: 'Model' },
  file: { text: 'text-sky-500', chip: 'bg-sky-500/15 text-sky-700 dark:text-sky-300', label: 'File' },
  missing: { text: 'text-[color:var(--t3)]', chip: 'bg-[var(--s2)] text-[color:var(--t3)]', label: 'Not verified' },
  running: { text: 'text-[color:var(--t2)]', chip: 'bg-[var(--s2)] text-[color:var(--t2)]', label: 'Working' },
};

function PullRow({ pulls }: { pulls: SourcePull[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const visible = pulls.filter((pull) => pull.status !== 'skipped');
  if (!visible.length) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {visible.map((pull) => {
          const style = ORIGIN_STYLE[pull.status === 'running' ? 'running' : pull.kind];
          const Icon = pull.kind === 'page' ? Link2 : pull.kind === 'web' ? Globe : pull.kind === 'model' ? Sparkles : pull.kind === 'file' ? Folder : UserRound;
          return (
            <button
              key={pull.kind}
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setOpen(open === pull.kind ? null : pull.kind);
              }}
              className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs', style.chip)}
            >
              {pull.status === 'running' ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Icon className="h-3.5 w-3.5" aria-hidden />}
              {pull.label}
            </button>
          );
        })}
      </div>
      {pulls
        .filter((pull) => pull.kind === open)
        .map((pull) => (
          <p key={pull.kind} className="text-sm leading-relaxed text-[color:var(--t2)]">
            {pull.detail}
          </p>
        ))}
    </div>
  );
}

function factTone(item: DeskFact): FactOrigin {
  if (item.origin) return item.origin;
  if (item.value === NOT_VERIFIED || item.source === 'not_verified') return 'missing';
  if (item.source === 'link') return 'page';
  if (item.source === 'web') return 'web';
  if (item.source === 'model') return 'model';
  return 'you';
}

function FactList({ facts }: { facts: DeskFact[] }) {
  return (
    <dl className="mt-5 flex flex-col gap-5">
      {facts.map((item) => {
        const Icon = FACT_ICONS[item.key] ?? Tag;
        const tone = factTone(item);
        const missing = tone === 'missing';
        return (
          <div key={`${item.key}-${item.value}`} className="flex items-start gap-3 text-sm">
            <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', ORIGIN_STYLE[tone].text)} aria-hidden />
            <div className="min-w-0">
              <dt className="text-xs text-[color:var(--t3)]">{item.label}</dt>
              <dd className={cn('mt-1 break-words leading-relaxed', missing && 'text-[color:var(--t3)]')}>{item.value}</dd>
              <p className={cn('mt-1 text-xs', ORIGIN_STYLE[tone].text)}>{item.detail || ORIGIN_STYLE[tone].label}</p>
            </div>
          </div>
        );
      })}
    </dl>
  );
}

function BriefBlock({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className="mt-4">
      <h4 className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="h-4 w-4 text-[color:var(--t3)]" aria-hidden />
        {title}
      </h4>
      <p className="mt-1 pl-6 text-sm text-[color:var(--t2)]">{children}</p>
    </div>
  );
}

function Section({
  title,
  icon: Icon,
  action,
  children,
}: {
  title: string;
  icon: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mb-5">
      <div className="mb-1 flex items-center justify-between px-1">
        <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
          <Icon className="h-3.5 w-3.5" aria-hidden />
          {title}
        </p>
        {action}
      </div>
      {children}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-1 py-1 text-xs text-[color:var(--t3)]">{children}</p>;
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[color:var(--t2)] hover:bg-[var(--s2)] hover:text-[color:var(--t1)]"
    >
      {children}
    </button>
  );
}

function TextAction({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-2 rounded-md px-1 py-1.5 text-left hover:bg-[var(--s2)]">
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {label}
    </button>
  );
}

function ChatRow({
  chat,
  active,
  onOpen,
  menuOpen,
  onMenu,
  onDelete,
  folders,
  onMove,
}: {
  chat: Chat;
  active: boolean;
  onOpen: () => void;
  menuOpen?: boolean;
  onMenu?: () => void;
  onDelete?: () => void;
  folders?: { id: string; name: string }[];
  onMove?: (folderId: string | null) => void;
}) {
  return (
    <div className={cn('rounded-lg', active && 'bg-[var(--s2)]')}>
      <div className="flex items-center">
        <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1.5 text-left text-sm">
          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
          <span className="truncate">{chat.title}</span>
        </button>
        {onMenu ? (
          <IconButton label={`Actions for ${chat.title}`} onClick={onMenu}>
            <MoreHorizontal className="h-4 w-4" />
          </IconButton>
        ) : null}
      </div>
      {menuOpen && onDelete && onMove ? (
        <div className="flex flex-col pb-1 pl-6 text-xs text-[color:var(--t2)]">
          <TextAction icon={Inbox} label="Move to Recents" onClick={() => onMove(null)} />
          {(folders ?? []).map((folder) => (
            <TextAction key={folder.id} icon={FolderInput} label={folder.name} onClick={() => onMove(folder.id)} />
          ))}
          <TextAction icon={Trash2} label="Delete chat" onClick={onDelete} />
        </div>
      ) : null}
    </div>
  );
}
