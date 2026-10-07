'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  archiveSession,
  createFolder as apiCreateFolder,
  createSession,
  deleteFolder as apiDeleteFolder,
  getSession,
  listSessions,
  moveSession,
  renameFolder as apiRenameFolder,
  renameSession,
  restoreSession,
  type DeskSession,
  type Library,
  type SessionDetail,
  type SessionInputBody,
} from './api';
import { isRailTab, optimisticRename, patchSession, removeSession, upsertSession, type RailTab } from './model';

const EMPTY: Library = { sessions: [], shared: [], folders: [] };
const POLL_MS = 2000;

type DialogState =
  | { kind: 'delete'; session: DeskSession }
  | { kind: 'share'; session: DeskSession; initial: 'teammate' | 'assign' }
  | null;

type DeskContextValue = {
  library: Library;
  libraryLoading: boolean;
  search: string;
  setSearch: (value: string) => void;
  showArchived: boolean;
  setShowArchived: (value: boolean) => void;
  activeId: string | null;
  detail: SessionDetail | null;
  detailError: string | null;
  refreshDetail: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  dataVersion: number;
  tab: RailTab;
  setTab: (tab: RailTab) => void;
  railOpen: boolean;
  setRailOpen: (open: boolean) => void;
  toast: string | null;
  notify: (message: string) => void;
  submitNew: (body: SessionInputBody) => Promise<void>;
  rename: (id: string, title: string) => Promise<void>;
  move: (id: string, folderId: string | null) => Promise<void>;
  archive: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  createFolder: (name: string) => Promise<void>;
  renameFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  dialog: DialogState;
  setDialog: (dialog: DialogState) => void;
};

const DeskContext = createContext<DeskContextValue | null>(null);

export function usePracticeDesk(): DeskContextValue {
  const value = useContext(DeskContext);
  if (!value) throw new Error('usePracticeDesk must be used inside PracticeDeskProvider');
  return value;
}

export function PracticeDeskProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ sessionId?: string }>();
  const searchParams = useSearchParams();
  const activeId = pathname?.startsWith('/practice-desk/assignments') ? null : params?.sessionId ?? null;

  const [library, setLibrary] = useState<Library>(EMPTY);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [detail, setDetail] = useState<SessionDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [tab, setTabState] = useState<RailTab>('library');
  const [railOpen, setRailOpen] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const libraryRef = useRef(library);
  libraryRef.current = library;

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => {
    if (!window.matchMedia('(min-width: 1024px)').matches) setRailOpen(false);
  }, []);

  useEffect(() => {
    const fromUrl = searchParams?.get('tab');
    if (isRailTab(fromUrl)) setTabState(fromUrl);
    else if (activeId) setTabState((current) => (current === 'library' ? 'facts' : current));
    else setTabState('library');
  }, [activeId, searchParams]);

  const setTab = useCallback((next: RailTab) => {
    setTabState(next);
    setRailOpen(true);
  }, []);

  const refreshLibrary = useCallback(async () => {
    try {
      const next = await listSessions({ search, archived: showArchived });
      setLibrary(next);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load your sessions.');
    } finally {
      setLibraryLoading(false);
    }
  }, [search, showArchived, notify]);

  useEffect(() => {
    const handle = setTimeout(() => void refreshLibrary(), search ? 250 : 0);
    return () => clearTimeout(handle);
  }, [refreshLibrary, search]);

  const refreshDetail = useCallback(async () => {
    if (!activeId) return;
    try {
      const next = await getSession(activeId);
      setDetail(next);
      setDetailError(null);
      setDataVersion((value) => value + 1);
      if (!showArchived && !search) setLibrary((current) => upsertSession(current, next.session));
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'This session could not be opened.');
    }
  }, [activeId, showArchived, search]);

  useEffect(() => {
    setDetail(null);
    setDetailError(null);
    if (activeId) void refreshDetail();
  }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const running = Boolean(detail?.ingest.running);
  useEffect(() => {
    if (!running) return;
    const handle = setInterval(() => void refreshDetail(), POLL_MS);
    return () => clearInterval(handle);
  }, [running, refreshDetail]);

  const submitNew = useCallback(
    async (body: SessionInputBody) => {
      const session = await createSession(body);
      setLibrary((current) => upsertSession(current, session));
      router.push(`/practice-desk/${session.id}?tab=facts`);
    },
    [router],
  );

  const rename = useCallback(
    async (id: string, title: string) => {
      const change = optimisticRename(libraryRef.current, id, title);
      if (!change) return;
      setLibrary(change.next);
      setDetail((current) =>
        current && current.session.id === id
          ? { ...current, session: { ...current.session, title: title.trim(), title_source: 'user' } }
          : current,
      );
      try {
        const saved = await renameSession(id, title.trim());
        setLibrary((current) => patchSession(current, id, saved));
      } catch (err) {
        setLibrary(change.previous);
        void refreshDetail();
        notify(err instanceof Error ? `Rename failed: ${err.message}` : 'Rename failed.');
      }
    },
    [notify, refreshDetail],
  );

  const move = useCallback(
    async (id: string, folderId: string | null) => {
      const previous = libraryRef.current;
      setLibrary(patchSession(previous, id, { folder_id: folderId }));
      try {
        await moveSession(id, folderId);
      } catch (err) {
        setLibrary(previous);
        notify(err instanceof Error ? err.message : 'Could not move that session.');
      }
    },
    [notify],
  );

  const archive = useCallback(
    async (id: string) => {
      const previous = libraryRef.current;
      setLibrary(removeSession(previous, id));
      try {
        await archiveSession(id);
        notify('Session removed from your list. Practice history and scores are kept.');
        if (id === activeId) router.push('/practice-desk');
      } catch (err) {
        setLibrary(previous);
        notify(err instanceof Error ? err.message : 'Could not delete that session.');
      }
    },
    [activeId, notify, router],
  );

  const restore = useCallback(
    async (id: string) => {
      try {
        await restoreSession(id);
        notify('Session restored.');
        await refreshLibrary();
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not restore that session.');
      }
    },
    [notify, refreshLibrary],
  );

  const createFolder = useCallback(
    async (name: string) => {
      try {
        const folder = await apiCreateFolder(name);
        setLibrary((current) => ({ ...current, folders: [folder, ...current.folders] }));
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not create that folder.');
      }
    },
    [notify],
  );

  const renameFolder = useCallback(
    async (id: string, name: string) => {
      const previous = libraryRef.current;
      setLibrary({ ...previous, folders: previous.folders.map((f) => (f.id === id ? { ...f, name } : f)) });
      try {
        await apiRenameFolder(id, name);
      } catch (err) {
        setLibrary(previous);
        notify(err instanceof Error ? err.message : 'Could not rename that folder.');
      }
    },
    [notify],
  );

  const deleteFolder = useCallback(
    async (id: string) => {
      const previous = libraryRef.current;
      setLibrary({
        ...previous,
        folders: previous.folders.filter((f) => f.id !== id),
        sessions: previous.sessions.map((s) => (s.folder_id === id ? { ...s, folder_id: null } : s)),
      });
      try {
        await apiDeleteFolder(id);
      } catch (err) {
        setLibrary(previous);
        notify(err instanceof Error ? err.message : 'Could not delete that folder.');
      }
    },
    [notify],
  );

  const value = useMemo<DeskContextValue>(
    () => ({
      library,
      libraryLoading,
      search,
      setSearch,
      showArchived,
      setShowArchived,
      activeId,
      detail,
      detailError,
      refreshDetail,
      refreshLibrary,
      dataVersion,
      tab,
      setTab,
      railOpen,
      setRailOpen,
      toast,
      notify,
      submitNew,
      rename,
      move,
      archive,
      restore,
      createFolder,
      renameFolder,
      deleteFolder,
      dialog,
      setDialog,
    }),
    [
      library,
      libraryLoading,
      search,
      showArchived,
      activeId,
      detail,
      detailError,
      refreshDetail,
      refreshLibrary,
      dataVersion,
      tab,
      setTab,
      railOpen,
      toast,
      notify,
      submitNew,
      rename,
      move,
      archive,
      restore,
      createFolder,
      renameFolder,
      deleteFolder,
      dialog,
    ],
  );

  return <DeskContext.Provider value={value}>{children}</DeskContext.Provider>;
}
