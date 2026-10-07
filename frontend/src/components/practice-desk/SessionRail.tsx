'use client';

import { forwardRef, useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { CheckSquare, FolderInput, FolderPlus, Inbox, Pin, PinOff, Plus, Search, Trash2, X } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { deleteDeskFile, purgeDeskScope, uploadDeskFile } from '@/features/open-house/api';
import {
  addFolderFile,
  assignChat,
  createFolder,
  createFolderWithChat,
  deleteChat,
  deleteChats,
  deleteFolder,
  moveChat,
  moveChats,
  newId,
  removeFolderFile,
  renameChat,
  renameFolder,
  searchChats,
  setPinned,
  shareChat,
  togglePin,
  type Chat,
  type DeskFile,
  type DeskState,
} from '@/features/open-house/desk/model';
import {
  chatStatus,
  groupByDate,
  mostRecentFolderId,
  railSections,
  selectRange,
  toDeskFile,
} from '@/features/open-house/desk/rail';
import { cn } from '@/lib/utils';
import { FolderRow } from './FolderRow';
import { PinnedSection } from './PinnedSection';
import { DRAG_TYPE, InlineRename, RailEmpty, RailIconButton, RailSectionLabel } from './RowMenu';
import { DeleteConfirm, SessionListItem, type SessionActions } from './SessionListItem';

type DeskChange = (current: DeskState) => DeskState;
type Uploading = Record<string, { key: string; name: string }[]>;

const SECTIONS_KEY = 'sn-practice-desk-sections';

function purge(scope: 'chat' | 'library', ids: string[]) {
  for (const id of ids) void purgeDeskScope(scope, id).catch(() => undefined);
}

export function SessionRail({
  desk,
  onChange,
  onOpen,
  onNewChat,
  onNotice,
  canAssign,
  query,
  onQuery,
  searchSignal,
}: {
  desk: DeskState;
  onChange: (change: DeskChange) => void;
  onOpen: (chatId: string) => void;
  onNewChat: () => void;
  onNotice: (message: string) => void;
  canAssign: boolean;
  query: string;
  onQuery: (value: string) => void;
  searchSignal: number;
}) {
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});
  const [collapsed, setCollapsed] = useState<{ libraries: boolean; chats: boolean }>({ libraries: false, chats: false });
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [addingFolder, setAddingFolder] = useState(false);
  const [droppingRecents, setDroppingRecents] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [uploading, setUploading] = useState<Uploading>({});
  const anchor = useRef<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(SECTIONS_KEY) || '{}');
      setCollapsed({ libraries: Boolean(saved.libraries), chats: Boolean(saved.chats) });
    } catch {
      // Section state is a preference; defaults are fine.
    }
  }, []);

  useEffect(() => {
    if (!searchSignal) return;
    setSearchOpen(true);
    const frame = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [searchSignal]);

  useEffect(() => {
    if (!selecting) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) exitSelect();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selecting]);

  const sections = useMemo(() => railSections(desk), [desk]);
  const groups = useMemo(
    () => Array.from(new Set(desk.chats.map((chat) => chat.assignedGroup).filter((name): name is string => Boolean(name)))),
    [desk.chats],
  );
  const defaultOpenId = useMemo(() => mostRecentFolderId(sections.folders), [sections.folders]);
  const activeFolderId = desk.chats.find((chat) => chat.id === desk.activeChatId)?.folderId ?? null;
  const results = query.trim() ? searchChats(desk, query) : null;
  const now = new Date();
  const folderName = (id: string | null) => desk.folders.find((folder) => folder.id === id)?.name;

  function isOpen(folderId: string) {
    return openFolders[folderId] ?? (folderId === defaultOpenId || folderId === activeFolderId);
  }

  function setOpen(folderId: string, open: boolean) {
    setOpenFolders((current) => ({ ...current, [folderId]: open }));
  }

  function toggleSection(name: 'libraries' | 'chats') {
    setCollapsed((current) => {
      const next = { ...current, [name]: !current[name] };
      window.localStorage.setItem(SECTIONS_KEY, JSON.stringify(next));
      return next;
    });
  }

  const visibleOrder = useMemo(() => {
    if (results) return results.map((chat) => chat.id);
    const ids = sections.pinned.map((chat) => chat.id);
    if (!collapsed.libraries) {
      for (const { folder, chats } of sections.folders) {
        if (openFolders[folder.id] ?? (folder.id === defaultOpenId || folder.id === activeFolderId)) {
          ids.push(...chats.map((chat) => chat.id));
        }
      }
    }
    if (!collapsed.chats) ids.push(...sections.recents.map((chat) => chat.id));
    return ids;
  }, [results, sections, collapsed, openFolders, defaultOpenId, activeFolderId]);

  function exitSelect() {
    setSelecting(false);
    setSelected(new Set());
    anchor.current = null;
  }

  function onSelect(id: string, mode: 'toggle' | 'range') {
    setSelecting(true);
    setSelected((current) => {
      const next = new Set(current);
      if (mode === 'range') {
        for (const pick of selectRange(visibleOrder, anchor.current, id)) next.add(pick);
      } else if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    anchor.current = id;
  }

  function move(chatId: string, folderId: string | null) {
    onChange((current) => moveChat(current, chatId, folderId));
    if (folderId) {
      setOpen(folderId, true);
      onNotice(`Moved to ${folderName(folderId) ?? 'library'}.`);
    } else {
      onNotice('Moved to Chats.');
    }
  }

  async function addLibraryFiles(folderId: string, files: File[]) {
    const pending = files.map((file) => ({ key: newId(), name: file.name, file }));
    setOpen(folderId, true);
    setUploading((current) => ({
      ...current,
      [folderId]: [...(current[folderId] ?? []), ...pending.map(({ key, name }) => ({ key, name }))],
    }));
    let added = 0;
    await Promise.all(
      pending.map(async ({ key, name, file }) => {
        try {
          const uploaded = await uploadDeskFile(file, 'library', folderId);
          onChange((current) => addFolderFile(current, folderId, toDeskFile(uploaded)));
          added += 1;
        } catch (err) {
          onNotice(`${name}: ${err instanceof Error ? err.message : 'could not be read.'}`);
        } finally {
          setUploading((current) => ({
            ...current,
            [folderId]: (current[folderId] ?? []).filter((item) => item.key !== key),
          }));
        }
      }),
    );
    if (added) {
      onNotice(
        `Added ${added} file${added === 1 ? '' : 's'} to ${folderName(folderId) ?? 'the library'}. Its chats now draw on ${added === 1 ? 'it' : 'them'}.`,
      );
    }
  }

  async function removeLibraryFile(folderId: string, file: DeskFile) {
    onChange((current) => removeFolderFile(current, folderId, file.id));
    try {
      await deleteDeskFile(file.id, 'library', folderId);
      onNotice(`Removed ${file.name}.`);
    } catch (err) {
      onChange((current) => addFolderFile(current, folderId, file));
      onNotice(err instanceof Error ? err.message : `Could not remove ${file.name}.`);
    }
  }

  const actions: SessionActions = {
    onOpen,
    onRename: (id, title) => onChange((current) => renameChat(current, id, title)),
    onTogglePin: (id) => onChange((current) => togglePin(current, id)),
    onMove: move,
    onMoveToNewFolder: (id) => {
      const folderId = newId();
      onChange((current) => createFolderWithChat(current, 'New library', id, folderId).state);
      setOpen(folderId, true);
      setRenamingFolderId(folderId);
    },
    onDelete: (id) => {
      onChange((current) => deleteChat(current, id));
      purge('chat', [id]);
      onNotice('Chat deleted. Your practice history stays saved.');
    },
    onShare: (id, teammate) => {
      onChange((current) => shareChat(current, id, teammate));
      onNotice(`Shared with ${teammate.trim()}.`);
    },
    onAssign: (id, group) => {
      onChange((current) => assignChat(current, id, group));
      onNotice(`Assigned to ${group.trim()}.`);
    },
    onSelect,
  };

  function row(chat: Chat) {
    return (
      <SessionListItem
        key={chat.id}
        id={chat.id}
        title={chat.title}
        statusPill={chatStatus(chat, now)}
        isPinned={Boolean(chat.pinned)}
        isActive={chat.id === desk.activeChatId}
        folderId={chat.folderId}
        folders={desk.folders}
        canAssign={canAssign}
        groups={groups}
        sharedWith={chat.sharedWith}
        assignedGroup={chat.assignedGroup}
        selecting={selecting}
        selected={selected.has(chat.id)}
        actions={actions}
      />
    );
  }

  const selectedIds = Array.from(selected);
  const allPinned = selectedIds.length > 0 && selectedIds.every((id) => desk.chats.find((chat) => chat.id === id)?.pinned);
  const showSearch = searchOpen || Boolean(query);

  return (
    <div className="flex min-h-0 flex-1 flex-col text-sm">
      <div className="shrink-0 px-2 pb-1">
        <button
          type="button"
          onClick={onNewChat}
          className="flex h-10 w-full items-center gap-3 rounded-lg px-2 text-left text-[color:var(--t1)] hover:bg-[color:color-mix(in_oklab,var(--t1)_6%,transparent)]"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--t1)_10%,transparent)]">
            <Plus className="h-4 w-4" aria-hidden />
          </span>
          New chat
        </button>
        {showSearch ? (
          <label className="mt-1 flex h-9 items-center gap-2 rounded-lg bg-[var(--bg)] px-2.5 text-[color:var(--t3)] ring-1 ring-[color:var(--line)] focus-within:ring-[color:var(--blue)]">
            <Search className="h-4 w-4 shrink-0" aria-hidden />
            <span className="sr-only">Search chats</span>
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => onQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  onQuery('');
                  setSearchOpen(false);
                }
              }}
              placeholder="Search chats"
              className="w-full bg-transparent text-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
            />
            <button
              type="button"
              aria-label="Close search"
              onClick={() => {
                onQuery('');
                setSearchOpen(false);
              }}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md hover:text-[color:var(--t1)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </label>
        ) : null}
      </div>

      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-6 pt-2">
        {results ? (
          <section aria-label="Search results">
            <RailSectionLabel>Results</RailSectionLabel>
            {results.length === 0 ? <RailEmpty>No chats match.</RailEmpty> : results.map(row)}
          </section>
        ) : (
          <>
            <section aria-label="Libraries" className="mb-5">
              <RailSectionLabel
                open={!collapsed.libraries}
                onToggle={() => toggleSection('libraries')}
                action={
                  <RailIconButton
                    label="New library"
                    onClick={() => {
                      if (collapsed.libraries) toggleSection('libraries');
                      setAddingFolder(true);
                    }}
                  >
                    <FolderPlus className="h-4 w-4" aria-hidden />
                  </RailIconButton>
                }
              >
                Libraries
              </RailSectionLabel>
              {collapsed.libraries ? null : (
                <>
                  {addingFolder ? (
                    <div className="flex h-9 items-center gap-2 px-2">
                      <FolderPlus className="h-4 w-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                      <InlineRename
                        value=""
                        label="New library name"
                        onCommit={(name) => {
                          const id = newId();
                          onChange((current) => createFolder(current, name, id));
                          setOpen(id, true);
                          setAddingFolder(false);
                        }}
                        onCancel={() => setAddingFolder(false)}
                      />
                    </div>
                  ) : null}
                  {sections.folders.length === 0 && !addingFolder ? (
                    <RailEmpty>Group chats into a library and add files they can all draw on.</RailEmpty>
                  ) : null}
                  {sections.folders.map(({ folder, chats }) => (
                    <FolderRow
                      key={folder.id}
                      id={folder.id}
                      name={folder.name}
                      count={chats.length}
                      open={isOpen(folder.id)}
                      renaming={renamingFolderId === folder.id}
                      files={folder.files ?? []}
                      uploading={uploading[folder.id] ?? []}
                      onToggle={() => setOpen(folder.id, !isOpen(folder.id))}
                      onStartRename={() => setRenamingFolderId(folder.id)}
                      onRename={(name) => {
                        onChange((current) => renameFolder(current, folder.id, name));
                        setRenamingFolderId(null);
                      }}
                      onCancelRename={() => setRenamingFolderId(null)}
                      onDelete={(withChats) => {
                        const inside = desk.chats.filter((chat) => chat.folderId === folder.id).map((chat) => chat.id);
                        onChange((current) => deleteFolder(current, folder.id, withChats));
                        purge('library', [folder.id]);
                        if (withChats) purge('chat', inside);
                        onNotice(withChats ? 'Library and its chats deleted.' : 'Library deleted. Its chats are back in Chats.');
                      }}
                      onDropChat={(chatId) => move(chatId, folder.id)}
                      onAddFiles={(files) => void addLibraryFiles(folder.id, files)}
                      onRemoveFile={(file) => void removeLibraryFile(folder.id, file)}
                    >
                      {chats.map(row)}
                    </FolderRow>
                  ))}
                </>
              )}
            </section>

            <PinnedSection count={sections.pinned.length}>{sections.pinned.map(row)}</PinnedSection>

            <RecentsDropZone
              active={droppingRecents}
              onActive={setDroppingRecents}
              onDropChat={(chatId) => {
                const chat = desk.chats.find((item) => item.id === chatId);
                if (chat && (chat.folderId || chat.pinned)) move(chatId, null);
              }}
            >
              <RailSectionLabel
                open={!collapsed.chats}
                onToggle={() => toggleSection('chats')}
                action={
                  sections.recents.length || sections.pinned.length ? (
                    <RailIconButton label={selecting ? 'Done selecting' : 'Select chats'} onClick={() => (selecting ? exitSelect() : setSelecting(true))}>
                      <CheckSquare className="h-4 w-4" aria-hidden />
                    </RailIconButton>
                  ) : null
                }
              >
                Chats
              </RailSectionLabel>
              {collapsed.chats ? null : (
                <>
                  {sections.recents.length === 0 ? <RailEmpty>Your chats show up here.</RailEmpty> : null}
                  {groupByDate(sections.recents, now).map((group) => (
                    <div key={group.label} className="mb-3">
                      <p className="px-2.5 pb-1 pt-1 text-[11px] font-medium text-[color:var(--t3)]">{group.label}</p>
                      {group.chats.map(row)}
                    </div>
                  ))}
                </>
              )}
            </RecentsDropZone>
          </>
        )}
      </div>

      {selecting ? (
        <SelectionBar
          count={selectedIds.length}
          total={visibleOrder.length}
          allPinned={allPinned}
          folders={desk.folders}
          onSelectAll={() => setSelected(new Set(visibleOrder))}
          onClear={() => setSelected(new Set())}
          onPin={() => {
            onChange((current) => setPinned(current, selectedIds, !allPinned));
            onNotice(`${allPinned ? 'Unpinned' : 'Pinned'} ${selectedIds.length} chat${selectedIds.length === 1 ? '' : 's'}.`);
            exitSelect();
          }}
          onMove={(folderId) => {
            onChange((current) => moveChats(current, selectedIds, folderId));
            if (folderId) setOpen(folderId, true);
            onNotice(`Moved ${selectedIds.length} chat${selectedIds.length === 1 ? '' : 's'} to ${folderId ? folderName(folderId) : 'Chats'}.`);
            exitSelect();
          }}
          onDelete={() => {
            onChange((current) => deleteChats(current, selectedIds));
            purge('chat', selectedIds);
            onNotice(`Deleted ${selectedIds.length} chat${selectedIds.length === 1 ? '' : 's'}. Your practice history stays saved.`);
            exitSelect();
          }}
          onDone={exitSelect}
        />
      ) : null}
    </div>
  );
}

function SelectionBar({
  count,
  total,
  allPinned,
  folders,
  onSelectAll,
  onClear,
  onPin,
  onMove,
  onDelete,
  onDone,
}: {
  count: number;
  total: number;
  allPinned: boolean;
  folders: { id: string; name: string }[];
  onSelectAll: () => void;
  onClear: () => void;
  onPin: () => void;
  onMove: (folderId: string | null) => void;
  onDelete: () => void;
  onDone: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const none = count === 0;
  return (
    <div className="shrink-0 border-t border-[color:var(--line)] px-3 py-2.5">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium">
          {none ? 'Select chats' : `${count} selected`}
        </p>
        <button
          type="button"
          onClick={count === total ? onClear : onSelectAll}
          disabled={total === 0}
          className="text-xs text-[color:var(--blue)] hover:underline disabled:opacity-40"
        >
          {count === total && total > 0 ? 'Clear' : 'Select all'}
        </button>
        <RailIconButton label="Done selecting" onClick={onDone}>
          <X className="h-4 w-4" aria-hidden />
        </RailIconButton>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <BarButton disabled={none} onClick={onPin} icon={allPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}>
          {allPinned ? 'Unpin' : 'Pin'}
        </BarButton>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild disabled={none}>
            <BarButton disabled={none} icon={<FolderInput className="h-4 w-4" />}>
              Move
            </BarButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" side="top" className="w-52 text-[13px]">
            {folders.map((folder) => (
              <DropdownMenuItem key={folder.id} onSelect={() => onMove(folder.id)}>
                <span className="truncate">{folder.name}</span>
              </DropdownMenuItem>
            ))}
            {folders.length ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem onSelect={() => onMove(null)}>
              <Inbox aria-hidden />
              Out of libraries
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Popover open={confirming} onOpenChange={setConfirming}>
          <PopoverTrigger asChild disabled={none}>
            <BarButton disabled={none} destructive icon={<Trash2 className="h-4 w-4" />}>
              Delete
            </BarButton>
          </PopoverTrigger>
          <PopoverContent side="top" align="end" className="w-72 bg-[var(--s1)] text-[13px] text-[color:var(--t1)]">
            <DeleteConfirm
              message={`Delete ${count} chat${count === 1 ? '' : 's'}? Your practice history stays saved.`}
              confirmLabel={`Delete ${count}`}
              onCancel={() => setConfirming(false)}
              onConfirm={() => {
                setConfirming(false);
                onDelete();
              }}
            />
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}

const BarButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { icon: ReactNode; destructive?: boolean }
>(({ icon, destructive, children, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    {...props}
    className={cn(
      'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[var(--bg)] text-xs ring-1 ring-[color:var(--line)] hover:bg-[color:color-mix(in_oklab,var(--t1)_6%,transparent)] disabled:pointer-events-none disabled:opacity-40',
      destructive && 'text-destructive',
      className,
    )}
  >
    {icon}
    {children}
  </button>
));
BarButton.displayName = 'BarButton';

function RecentsDropZone({
  active,
  onActive,
  onDropChat,
  children,
}: {
  active: boolean;
  onActive: (value: boolean) => void;
  onDropChat: (chatId: string) => void;
  children: ReactNode;
}) {
  return (
    <section
      aria-label="Chats"
      className={cn('min-h-16 rounded-lg', active && 'bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)] ring-1 ring-[color:var(--blue)]')}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        onActive(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onActive(false);
      }}
      onDrop={(event) => {
        const chatId = event.dataTransfer.getData(DRAG_TYPE);
        onActive(false);
        if (!chatId) return;
        event.preventDefault();
        onDropChat(chatId);
      }}
    >
      {children}
    </section>
  );
}
