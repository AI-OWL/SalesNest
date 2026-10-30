'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowUp,
  CircleDashed,
  CircleHelp,
  FileText,
  History,
  House,
  ListChecks,
  Loader2,
  MessageCircleWarning,
  MessageSquare,
  Mic,
  PanelRight,
  Paperclip,
  Pencil,
  Plus,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { AssignRepsDialog } from '@/components/practice-desk/AssignRepsDialog';
import { ChatFilesPane } from '@/components/practice-desk/ChatFilesPane';
import { DeskSidebar, type SidebarView } from '@/components/practice-desk/DeskSidebar';
import { FILE_ACCEPT } from '@/components/practice-desk/FolderRow';
import { SessionRail } from '@/components/practice-desk/SessionRail';
import {
  deleteDeskFile,
  getDeskPracticeResult,
  getDeskState,
  purgeDeskScope,
  putDeskState,
  researchDesk,
  saveDeskScenario,
  startDeskPractice,
  uploadDeskFile,
} from '@/features/open-house/api';
import {
  DeskBriefView,
  FactGrid,
  PracticeRunCard,
  PullRow,
  type BriefBusy,
} from '@/features/open-house/components/DeskBrief';
import {
  NOT_VERIFIED,
  addChatFiles,
  addPracticeRun,
  appendTurn,
  applyResearch,
  emptyDesk,
  findUrl,
  newId,
  organizeTurn,
  practiceBrief,
  practicePending,
  practiceResultFrom,
  removeChatFile,
  renameChat,
  setPracticeResult,
  suggestTitle,
  waitingPulls,
  type DeskFile,
  type DeskState,
  type OrganizedTurn,
} from '@/features/open-house/desk/model';
import { demoDesk, toDeskFile } from '@/features/open-house/desk/rail';
import { loadDesk, mergeDesks, saveDesk } from '@/features/open-house/desk/storage';

type SpeechRec = {
  continuous: boolean;
  interimResults: boolean;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
};

type DetailTab = 'facts' | 'questions' | 'practice' | 'history' | 'files';

const TABS: { id: DetailTab; label: string; icon: LucideIcon }[] = [
  { id: 'facts', label: 'Facts', icon: ListChecks },
  { id: 'questions', label: 'Verify', icon: CircleHelp },
  { id: 'practice', label: 'Practice', icon: Mic },
  { id: 'history', label: 'History', icon: History },
  { id: 'files', label: 'Files', icon: FileText },
];

type ComposerUpload = {
  key: string;
  name: string;
  status: 'reading' | 'ready' | 'failed';
  file?: DeskFile;
  error?: string;
};

type BusyState = { turnId: string; kind: Exclude<BriefBusy, null>; focus: string } | null;

type Starter = { label: string; icon: LucideIcon; text: string; files?: boolean };

const STARTERS: Starter[] = [
  { label: 'Prep a listing call', icon: House, text: 'Help me prep for a call about this listing: ' },
  { label: 'Handle a price objection', icon: MessageCircleWarning, text: 'The buyer says the price is too high. Help me answer it for: ' },
  { label: 'Practice a first call', icon: Mic, text: 'Set up a first-call practice for: ' },
  { label: 'Add files', icon: Paperclip, text: '', files: true },
];

export function PracticeDesk() {
  const router = useRouter();
  const [desk, setDesk] = useState<DeskState>(emptyDesk);
  const userId = useAuthStore((state) => state.user?.id ?? '');
  /** Account whose desk is loaded. Nothing is shown or saved while it differs from the signed-in one. */
  const [owner, setOwner] = useState('');
  /** Account whose server copy has been read; until then the server is never overwritten. */
  const [serverOwner, setServerOwner] = useState('');
  const pendingSync = useRef<{ owner: string; desk: DeskState } | null>(null);

  /** Sends one account's desk to the server, but only while that account is still the one signed in. */
  async function pushDesk(account: string, state: DeskState) {
    if (useAuthStore.getState().user?.id !== account) return;
    try {
      await putDeskState(state);
      if (pendingSync.current?.desk === state) pendingSync.current = null;
      saveDesk(account, state, true);
    } catch {
      // Kept in this account's browser copy and retried on the next change or visit.
    }
  }
  const [sideOpen, setSideOpen] = useState(true);
  const [sideView, setSideView] = useState<SidebarView>('chats');
  const [detailTab, setDetailTab] = useState<DetailTab>('facts');
  const [searchSignal, setSearchSignal] = useState(0);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [link, setLink] = useState('');
  const [uploads, setUploads] = useState<ComposerUpload[]>([]);
  const [draftChatId, setDraftChatId] = useState(() => newId());
  const [dropActive, setDropActive] = useState(false);
  const [listening, setListening] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const listenRef = useRef<{ stop: () => void } | null>(null);
  const [titleOverride, setTitleOverride] = useState('');
  const [focusTurnId, setFocusTurnId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [busy, setBusy] = useState<BusyState>(null);
  const [assignTurn, setAssignTurn] = useState<OrganizedTurn | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const role = useAuthStore((state) => state.role);
  const canAssign = role === 'owner' || role === 'admin';

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const preview = params.get('railDemo') === '1';
    const returnChat = params.get('chat');
    const scored = params.get('scored');

    /** Coming back from a scored practice call: reopen that chat and attach the run. */
    const withReturn = (state: DeskState) => {
      const chat = returnChat ? state.chats.find((item) => item.id === returnChat) : undefined;
      if (!chat) return state;
      const next = { ...state, activeChatId: chat.id };
      if (!scored || (chat.practice ?? []).some((run) => run.sessionId === scored)) return next;
      return addPracticeRun(next, chat.id, {
        sessionId: scored,
        turnId: chat.turns[chat.turns.length - 1]?.id ?? '',
        focus: '',
        title: chat.title,
        startedAt: new Date().toISOString(),
      });
    };

    const cached = preview ? { desk: demoDesk(), synced: false } : loadDesk(userId);
    const initial = withReturn(cached.desk);
    setDemo(preview);
    setDesk(initial);
    setOwner(userId);
    setServerOwner('');
    setDraft('');
    setLink('');
    setUploads([]);
    setTitleOverride('');
    setFocusTurnId(null);
    setDraftChatId(newId());
    setQuery('');
    setError(null);
    setBusy(null);
    setAssignTurn(null);
    const mobile = !window.matchMedia('(min-width: 768px)').matches;
    if (initial.activeChatId === returnChat && scored) {
      setDetailTab('practice');
      setSideView('details');
      setSideOpen(!mobile);
    } else if (mobile) {
      setSideOpen(false);
    }
    if (returnChat || scored) {
      window.history.replaceState(null, '', preview ? '/open-house?railDemo=1' : '/open-house');
    }
    if (preview) return;

    void getDeskState()
      .then(({ state }) => {
        if (cancelled) return;
        if (state) {
          setDesk((current) => withReturn(cached.synced ? state : mergeDesks(state, current)));
        }
        setServerOwner(userId);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!owner || owner !== userId || demo) return;
    saveDesk(owner, desk);
    if (serverOwner !== owner) return;
    pendingSync.current = { owner, desk };
    const timer = setTimeout(() => void pushDesk(owner, desk), 800);
    return () => clearTimeout(timer);
  }, [desk, owner, serverOwner, userId, demo]);

  useEffect(
    () => () => {
      const pending = pendingSync.current;
      if (pending) void pushDesk(pending.owner, pending.desk);
    },
    [],
  );

  useLayoutEffect(() => {
    const node = draftRef.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 200)}px`;
  }, [draft, desk.activeChatId]);

  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
  }, []);

  const active = desk.chats.find((chat) => chat.id === desk.activeChatId) ?? null;
  const focus =
    active?.turns.find((turn) => turn.id === focusTurnId) ?? active?.turns[active.turns.length - 1] ?? null;
  const library = active?.folderId ? desk.folders.find((folder) => folder.id === active.folderId) ?? null : null;
  const autoTitle = suggestTitle(draft, link);
  const headerTitle = active?.turns.length
    ? active.title
    : titleOverride || (active?.titleLocked ? active.title : autoTitle) || active?.title || 'New chat';
  const headerAuto = !active?.turns.length && !titleOverride && !active?.titleLocked;
  const runs = active?.practice ?? [];
  const pendingKey = runs
    .filter(practicePending)
    .map((run) => run.sessionId)
    .join(',');

  useEffect(() => {
    if (!pendingKey || demo) return;
    let cancelled = false;
    let checks = 0;
    const ids = pendingKey.split(',');
    const check = () => {
      checks += 1;
      for (const id of ids) {
        void getDeskPracticeResult(id)
          .then((out) => {
            if (!cancelled) setDesk((current) => setPracticeResult(current, id, practiceResultFrom(out)));
          })
          .catch(() => undefined);
      }
    };
    check();
    const timer = setInterval(() => {
      if (checks >= 60) {
        clearInterval(timer);
        return;
      }
      check();
    }, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pendingKey, demo]);

  function renameCurrent(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (active) setDesk((current) => renameChat(current, active.id, trimmed));
    else setTitleOverride(trimmed.slice(0, 120));
  }
  const reading = uploads.some((item) => item.status === 'reading');
  const readyUploads = uploads.filter((item) => item.status === 'ready' && item.file);

  function showNotice(message: string) {
    setNotice(message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4500);
  }

  function showDetails(tab: DetailTab) {
    setDetailTab(tab);
    setSideView('details');
    setSideOpen(true);
  }

  /** Files uploaded for a chat that was never sent would otherwise sit on the server. */
  function discardDraftUploads() {
    if (!desk.activeChatId && uploads.some((item) => item.status === 'ready')) {
      void purgeDeskScope('chat', draftChatId).catch(() => undefined);
    }
    setUploads([]);
    setTitleOverride('');
  }

  function startNewChat() {
    discardDraftUploads();
    setDesk((current) => ({ ...current, activeChatId: null }));
    setDraftChatId(newId());
    setFocusTurnId(null);
    setDraft('');
    setLink('');
    setSideView('chats');
  }

  function openChat(chatId: string) {
    const chat = desk.chats.find((item) => item.id === chatId);
    if (!chat) return;
    if (chat.id !== desk.activeChatId) discardDraftUploads();
    setDesk((current) => ({ ...current, activeChatId: chat.id }));
    setFocusTurnId(chat.turns[chat.turns.length - 1]?.id ?? null);
    if (!window.matchMedia('(min-width: 768px)').matches) setSideOpen(false);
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
          title: chat.turns[0]?.id === id && updated && !chat.titleLocked ? updated.title : chat.title,
          turns,
        };
      }),
    }));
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

  /** Uploads index in the background; the rep can keep typing while they read. */
  function onPickFiles(files: File[]) {
    if (!files.length) return;
    setError(null);
    const target = desk.activeChatId ?? draftChatId;
    const pending = files.map((file) => ({ key: newId(), file }));
    setUploads((current) => [
      ...current,
      ...pending.map(({ key, file }) => ({ key, name: file.name, status: 'reading' as const })),
    ]);
    for (const { key, file } of pending) {
      void uploadDeskFile(file, 'chat', target)
        .then((uploaded) => {
          const saved = toDeskFile(uploaded);
          setUploads((current) =>
            current.map((item) => (item.key === key ? { ...item, status: 'ready', file: saved } : item)),
          );
          setDesk((current) =>
            current.chats.some((chat) => chat.id === target) ? addChatFiles(current, target, [saved]) : current,
          );
        })
        .catch((err) => {
          setUploads((current) =>
            current.map((item) =>
              item.key === key
                ? { ...item, status: 'failed', error: err instanceof Error ? err.message : 'Could not read that file.' }
                : item,
            ),
          );
        });
    }
  }

  function removeUpload(item: ComposerUpload) {
    setUploads((current) => current.filter((entry) => entry.key !== item.key));
    if (item.status !== 'ready' || !item.file) return;
    const target = desk.activeChatId ?? draftChatId;
    setDesk((current) => removeChatFile(current, target, item.file!.id));
    void deleteDeskFile(item.file.id, 'chat', target).catch(() => undefined);
  }

  async function removeChatFileEverywhere(file: DeskFile) {
    if (!active) return;
    const chatId = active.id;
    setDesk((current) => removeChatFile(current, chatId, file.id));
    try {
      await deleteDeskFile(file.id, 'chat', chatId);
      showNotice(`Removed ${file.name}.`);
    } catch (err) {
      setDesk((current) => addChatFiles(current, chatId, [file]));
      showNotice(err instanceof Error ? err.message : `Could not remove ${file.name}.`);
    }
  }

  async function send() {
    const prompt = draft.trim();
    const source = findUrl(prompt, link.trim()) || '';
    if (reading || (!prompt && !source && !readyUploads.length)) return;
    setSending(true);
    setError(null);
    const chatId = desk.activeChatId ?? draftChatId;
    const isNew = !desk.activeChatId;
    const newFiles = readyUploads.map((item) => item.file!);
    const knownFiles = [...(active?.files ?? []), ...(isNew ? newFiles : []), ...(library?.files ?? [])];
    const fileLabel = knownFiles.length
      ? knownFiles.length === 1
        ? knownFiles[0].name
        : `${knownFiles.length} files`
      : null;
    const shown = [prompt, newFiles.length ? `Files: ${newFiles.map((file) => file.name).join(', ')}` : '']
      .filter(Boolean)
      .join('\n');
    const turn = {
      ...organizeTurn(shown || source, source, 'Auto'),
      pending: true,
      pulls: waitingPulls(source || null, fileLabel),
    };
    let next = appendTurn(desk, desk.activeChatId, turn, chatId);
    if (isNew) next = addChatFiles(next, chatId, newFiles);
    if (titleOverride) next = renameChat(next, chatId, titleOverride);
    setDesk(next);
    setFocusTurnId(turn.id);
    setDraft('');
    setLink('');
    setUploads([]);
    setTitleOverride('');
    if (isNew) setDraftChatId(newId());
    void researchDesk({
      prompt: prompt || (newFiles.length ? `Summarize ${newFiles.map((file) => file.name).join(', ')} for this practice.` : ''),
      link: source,
      domain: 'Auto',
      chat_id: chatId,
      library_id: next.chats.find((chat) => chat.id === chatId)?.folderId ?? '',
    })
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
  }

  /** Opens a Training Hub voice call built from this brief. Scoring and History are the hub's own. */
  async function beginPractice(turn: OrganizedTurn, focusQuestion = '') {
    if (!active || turn.pending) return;
    const chatId = active.id;
    setBusy({ turnId: turn.id, kind: 'practice', focus: focusQuestion });
    setError(null);
    try {
      const started = await startDeskPractice(practiceBrief(turn, chatId, focusQuestion));
      const next = addPracticeRun(desk, chatId, {
        sessionId: started.session_id,
        turnId: turn.id,
        focus: focusQuestion,
        title: turn.title,
        startedAt: new Date().toISOString(),
      });
      setDesk(next);
      if (!demo && owner === userId) {
        saveDesk(owner, next);
        if (serverOwner === owner) pendingSync.current = { owner, desk: next };
      }
      router.push(started.training_path);
    } catch (err) {
      setBusy(null);
      setError(err instanceof Error ? err.message : 'The practice call did not open. Your brief is still saved.');
    }
  }

  async function saveScenario(turn: OrganizedTurn, assigneeIds: string[] = []) {
    if (!active || turn.pending) return;
    setBusy({ turnId: turn.id, kind: assigneeIds.length ? 'assign' : 'save', focus: '' });
    try {
      const saved = await saveDeskScenario(practiceBrief(turn, active.id), assigneeIds);
      patchTurn(turn.id, (item) => ({ ...item, scenarioHubPath: saved.hub_path }));
      setAssignTurn(null);
      showNotice(
        assigneeIds.length
          ? `Assigned “${saved.title}” to ${saved.assigned_count} ${saved.assigned_count === 1 ? 'rep' : 'reps'}.`
          : `Saved “${saved.title}” to your Training Hub scenarios.`,
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Could not save that scenario.');
    } finally {
      setBusy(null);
    }
  }

  function briefActions(turn: OrganizedTurn) {
    const mine = busy?.turnId === turn.id ? busy : null;
    return {
      canAssign,
      disabled: busy !== null,
      busy: mine ? mine.kind : null,
      practicingFocus: mine?.kind === 'practice' ? mine.focus : null,
      savedHubPath: turn.scenarioHubPath ?? null,
      onPractice: (focusQuestion?: string) => void beginPractice(turn, focusQuestion ?? ''),
      onSave: () => void saveScenario(turn),
      onAssign: () => setAssignTurn(turn),
    } as const;
  }

  const detailsPane = (
    <>
      <div className="flex shrink-0 gap-0.5 overflow-x-auto px-2 pb-2 sn-scrollbar-none" role="tablist" aria-label="Chat details">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = detailTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setDetailTab(tab.id)}
              className={cn(
                'flex shrink-0 flex-col items-center gap-1 px-2.5 py-1.5 text-[11px]',
                selected ? 'text-[color:var(--t1)]' : 'text-[color:var(--t3)] hover:text-[color:var(--t1)]',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {tab.label}
              <span className={cn('h-0.5 w-4 rounded-full', selected ? 'bg-[var(--blue)]' : 'bg-transparent')} />
            </button>
          );
        })}
      </div>

      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto px-3 pb-4 text-sm">
        {detailTab === 'files' && active ? (
          <ChatFilesPane
            chatFiles={active.files ?? []}
            libraryName={library?.name ?? null}
            libraryFiles={library?.files ?? []}
            onAdd={() => fileRef.current?.click()}
            onRemove={(file) => void removeChatFileEverywhere(file)}
          />
        ) : null}

        {detailTab !== 'files' && !focus ? (
          <p className="flex items-start gap-2 px-1 py-2 text-[color:var(--t3)]">
            <MessageSquare className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            Send a note to open its facts, gaps, practice, and history.
          </p>
        ) : null}

        {focus && detailTab === 'facts' ? (
          <div className="px-2 py-3">
            {focus.pending ? <PullRow pulls={focus.pulls ?? []} /> : <FactGrid facts={focus.facts} columns={1} />}
          </div>
        ) : null}

        {focus && detailTab === 'questions' ? (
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

        {focus && detailTab === 'practice' ? (
          <div className="flex flex-col gap-5 px-1 py-3">
            <button
              type="button"
              disabled={busy !== null || focus.pending}
              onClick={() => void beginPractice(focus)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[var(--blue)] px-4 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy?.kind === 'practice' && busy.turnId === focus.id && !busy.focus ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Mic className="h-4 w-4" aria-hidden />
              )}
              Practice the full call
            </button>

            {runs.length ? (
              <section>
                <p className="px-1 text-xs font-medium uppercase tracking-wide text-[color:var(--t3)]">Post-call analysis</p>
                <div className="mt-2 flex flex-col gap-2">
                  {runs.map((run) => (
                    <PracticeRunCard key={run.sessionId} run={run} compact />
                  ))}
                </div>
              </section>
            ) : null}

            {(focus.objections ?? []).length ? (
              <section>
                <p className="px-1 text-xs font-medium uppercase tracking-wide text-[color:var(--t3)]">Drill one objection</p>
                <ul className="mt-2 flex flex-col gap-2">
                  {(focus.objections ?? []).map((item) => (
                    <li key={item.question} className="rounded-xl bg-[var(--s2)] p-3">
                      <p className="text-sm font-medium leading-snug">“{item.question}”</p>
                      <p className="mt-1.5 line-clamp-3 text-xs leading-5 text-[color:var(--t2)]">{item.answer}</p>
                      <button
                        type="button"
                        disabled={busy !== null}
                        className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[color:var(--blue)] disabled:opacity-50"
                        onClick={() => void beginPractice(focus, item.question)}
                      >
                        {busy?.kind === 'practice' && busy.focus === item.question ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                        ) : (
                          <Mic className="h-3.5 w-3.5" aria-hidden />
                        )}
                        Practice this objection
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        ) : null}

        {focus && detailTab === 'history' && active ? (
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
    </>
  );

  const empty = !active || active.turns.length === 0;
  const canSend = !sending && !reading && Boolean(draft.trim() || link.trim() || readyUploads.length);

  function applyStarter(starter: Starter) {
    if (starter.files) {
      fileRef.current?.click();
      return;
    }
    setDraft(starter.text);
    requestAnimationFrame(() => {
      const node = draftRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(starter.text.length, starter.text.length);
    });
  }

  const noticeBar = notice ? (
    <div className="pointer-events-none flex justify-center px-6">
      <p
        role="status"
        aria-live="polite"
        className="mb-2 max-w-xl truncate rounded-full bg-[var(--s1)] px-4 py-2 text-xs text-[color:var(--t1)] shadow-sm ring-1 ring-[color:var(--line)]"
        title={notice}
      >
        {notice}
      </p>
    </div>
  ) : null;

  const composer = (
    <form
      className="w-full"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setDropActive(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropActive(false);
      }}
      onDrop={(event) => {
        const dropped = Array.from(event.dataTransfer.files ?? []);
        setDropActive(false);
        if (!dropped.length) return;
        event.preventDefault();
        onPickFiles(dropped);
      }}
    >
      <div
        className={cn(
          'flex w-full cursor-text flex-col gap-1.5 rounded-[28px] bg-[var(--s1)] px-3 pb-2.5 pt-3 shadow-[0_4px_16px_rgba(15,23,42,0.06)] ring-1 ring-[color:var(--line)] transition-shadow focus-within:shadow-[0_6px_22px_rgba(15,23,42,0.09)] dark:bg-[var(--s3)]',
          dropActive && 'ring-2 ring-[color:var(--blue)]',
        )}
        onClick={(event) => {
          if (event.target === event.currentTarget) draftRef.current?.focus();
        }}
      >
        {uploads.length ? (
          <ul className="flex flex-wrap gap-2 px-1 pb-1" aria-label="Attached files">
            {uploads.map((item) => (
              <li
                key={item.key}
                title={item.error || item.name}
                className={cn(
                  'inline-flex max-w-[16rem] items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs ring-1',
                  item.status === 'failed'
                    ? 'text-destructive ring-destructive/40'
                    : 'bg-[var(--s3)] text-[color:var(--t2)] ring-[color:var(--line)]',
                )}
              >
                {item.status === 'reading' ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
                ) : item.status === 'failed' ? (
                  <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
                ) : (
                  <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden />
                )}
                <span className="min-w-0 truncate">{item.name}</span>
                <span className="shrink-0 text-[10px] text-[color:var(--t3)]">
                  {item.status === 'reading'
                    ? 'Reading…'
                    : item.status === 'failed'
                      ? 'Failed'
                      : `${item.file?.chunks ?? 0} passages`}
                </span>
                {item.status === 'reading' ? null : (
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    className="shrink-0 text-[color:var(--t3)] hover:text-[color:var(--t1)]"
                    onClick={() => removeUpload(item)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        <textarea
          ref={draftRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void send();
            }
          }}
          rows={1}
          aria-label="Message the practice desk"
          placeholder={dropActive ? 'Drop files to add them to this chat' : 'Paste a listing link, or describe the offer'}
          className="max-h-[200px] w-full resize-none bg-transparent px-2 text-base leading-6 outline-none placeholder:text-[color:var(--t3)]"
        />
        <div className="flex items-center gap-1">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept={FILE_ACCEPT}
            className="hidden"
            onChange={(event) => {
              onPickFiles(Array.from(event.target.files ?? []));
              event.target.value = '';
            }}
          />
          <button
            type="button"
            aria-label="Add files"
            title="Add files"
            onClick={() => fileRef.current?.click()}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[color:var(--t1)] hover:bg-[color:color-mix(in_oklab,var(--t1)_7%,transparent)]"
          >
            <Plus className="h-5 w-5" />
          </button>
          <span className="flex-1" />
          {reading ? <span className="mr-1 text-xs text-[color:var(--t3)]">Reading files…</span> : null}
          <button
            type="button"
            aria-label={listening ? 'Stop voice typing' : 'Voice typing'}
            title={listening ? 'Stop voice typing' : 'Voice typing'}
            onClick={toggleMic}
            className={cn(
              'inline-flex h-9 w-9 items-center justify-center rounded-full',
              listening
                ? 'bg-[var(--blue)] text-white'
                : 'text-[color:var(--t1)] hover:bg-[color:color-mix(in_oklab,var(--t1)_7%,transparent)]',
            )}
          >
            <Mic className="h-[18px] w-[18px]" />
          </button>
          <button
            type="submit"
            disabled={!canSend}
            aria-label={sending ? 'Building brief' : reading ? 'Waiting for files' : 'Send'}
            title={reading ? 'Files are still being read' : 'Send'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--t1)] text-[color:var(--s1)] transition-colors hover:opacity-85 disabled:bg-[color:color-mix(in_oklab,var(--t1)_14%,transparent)] disabled:text-[color:var(--s1)] dark:disabled:text-[color:var(--t3)]"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.5} />}
          </button>
        </div>
      </div>
    </form>
  );

  if (!owner || owner !== userId) {
    return <div className="flex h-full min-h-0 w-full flex-1 bg-[var(--s1)]" aria-busy="true" />;
  }

  return (
    <div className="relative flex h-full min-h-0 w-full flex-1 overflow-hidden bg-[var(--s1)] text-[color:var(--t1)]">
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-4 sm:px-6">
          <EditableTitle
            key={active?.id ?? 'draft'}
            value={headerTitle}
            auto={headerAuto}
            onRename={renameCurrent}
          />
          {!sideOpen ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-sm text-[color:var(--t2)] md:hidden"
              onClick={() => setSideOpen(true)}
            >
              <PanelRight className="h-4 w-4" aria-hidden />
              Chats
            </button>
          ) : null}
        </header>

        {empty ? (
          <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-4 sm:px-6">
            <div className="flex w-full max-w-3xl flex-1 flex-col items-center justify-center pb-[12vh]">
              <h2 className="text-center text-[28px] font-semibold tracking-tight">
                What should this practice be about?
              </h2>
              <div className="mt-8 w-full">
                {noticeBar}
                {composer}
              </div>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {STARTERS.map((starter) => (
                  <button
                    key={starter.label}
                    type="button"
                    onClick={() => applyStarter(starter)}
                    className="inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm text-[color:var(--t2)] ring-1 ring-[color:var(--line)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--t1)_5%,transparent)] hover:text-[color:var(--t1)]"
                  >
                    <starter.icon className="h-4 w-4 text-[color:var(--t3)]" aria-hidden />
                    {starter.label}
                  </button>
                ))}
              </div>
              {error ? (
                <p className="mt-6 flex items-start gap-2 text-sm text-[color:var(--t2)]">
                  <CircleHelp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  {error}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-10 pt-4 sm:px-6">
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-16">
                {(active?.turns ?? []).map((turn) => (
                  <DeskBriefView
                    key={turn.id}
                    turn={turn}
                    selected={focus?.id === turn.id}
                    onSelect={() => setFocusTurnId(turn.id)}
                    runs={runs.filter((run) => run.turnId === turn.id)}
                    actions={briefActions(turn)}
                  />
                ))}
                {error ? (
                  <p className="flex items-start gap-2 text-sm text-[color:var(--t2)]">
                    <CircleHelp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    {error}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="relative shrink-0 px-4 pb-3 sm:px-6">
              <div
                className="pointer-events-none absolute inset-x-0 -top-8 h-8 bg-gradient-to-t from-[var(--s1)] to-transparent"
                aria-hidden
              />
              <div className="mx-auto w-full max-w-3xl">
                {noticeBar}
                {composer}
                <p className="mt-2 text-center text-xs text-[color:var(--t3)]">
                  The desk can get things wrong. Check anything marked {NOT_VERIFIED.toLowerCase()} before you quote it.
                </p>
              </div>
            </div>
          </>
        )}
      </section>

      <DeskSidebar
        open={sideOpen}
        onOpenChange={setSideOpen}
        view={sideView}
        onView={setSideView}
        detailsAvailable={Boolean(active)}
        onNewChat={startNewChat}
        onSearch={() => setSearchSignal((value) => value + 1)}
        title={sideView === 'details' && active ? active.title : 'Practice desk'}
        details={detailsPane}
        footer={
          demo ? (
            <p className="shrink-0 truncate border-t border-[color:var(--line)] px-4 py-2.5 text-xs text-[color:var(--t2)]">
              Preview data. Changes here are not saved.
            </p>
          ) : null
        }
      >
        <SessionRail
          desk={desk}
          onChange={setDesk}
          onOpen={openChat}
          onNewChat={startNewChat}
          onNotice={showNotice}
          canAssign={canAssign}
          query={query}
          onQuery={setQuery}
          searchSignal={searchSignal}
        />
      </DeskSidebar>

      {canAssign ? (
        <AssignRepsDialog
          open={assignTurn !== null}
          onOpenChange={(open) => {
            if (!open) setAssignTurn(null);
          }}
          title={assignTurn?.title ?? ''}
          busy={busy?.kind === 'assign'}
          onAssign={(repIds) => {
            if (assignTurn) void saveScenario(assignTurn, repIds);
          }}
        />
      ) : null}
    </div>
  );
}

function EditableTitle({
  value,
  auto,
  onRename,
}: {
  value: string;
  auto: boolean;
  onRename: (name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  function begin() {
    setText(value === 'New chat' ? '' : value);
    setEditing(true);
  }

  function commit() {
    setEditing(false);
    if (text.trim() && (text.trim() !== value || auto)) onRename(text);
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={text}
        maxLength={120}
        aria-label="Chat title"
        placeholder="Name this chat"
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            setEditing(false);
          }
        }}
        className="-ml-2 min-w-0 flex-1 rounded-md bg-[var(--s1)] px-2 py-1 text-sm font-medium outline-none ring-1 ring-[color:var(--line)] focus:ring-[color:var(--blue)]"
      />
    );
  }

  return (
    <h1 className="group -ml-2 flex min-w-0 items-center gap-1.5">
      <button
        type="button"
        onClick={begin}
        title="Rename chat"
        className={cn(
          'min-w-0 truncate rounded-md px-2 py-1 text-left text-sm font-medium hover:bg-[var(--s1)]',
          auto && 'text-[color:var(--t2)]',
        )}
      >
        {value}
      </button>
      <button
        type="button"
        onClick={begin}
        aria-label="Rename chat"
        className="shrink-0 rounded-md p-1 text-[color:var(--t3)] opacity-0 transition-opacity hover:text-[color:var(--t1)] focus-visible:opacity-100 group-hover:opacity-100"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden />
      </button>
    </h1>
  );
}
