'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  CheckSquare,
  FolderInput,
  FolderMinus,
  FolderPlus,
  Pencil,
  Pin,
  PinOff,
  Share2,
  Trash2,
  UsersRound,
} from 'lucide-react';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { RAIL_STATUS_LABEL, type RailStatus } from '@/features/open-house/desk/rail';
import { cn } from '@/lib/utils';
import { DRAG_TYPE, InlineRename, ROW_ACTIVE, ROW_BASE, ROW_HOVER, RowKebab, RowMenu, useRowMenu } from './RowMenu';

export type SessionActions = {
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onTogglePin: (id: string) => void;
  onMove: (id: string, folderId: string | null) => void;
  onMoveToNewFolder: (id: string) => void;
  onDelete: (id: string) => void;
  onShare: (id: string, teammate: string) => void;
  onAssign: (id: string, group: string) => void;
  /** `toggle` flips one row (Cmd/Ctrl-click, checkbox); `range` extends from the last pick (Shift-click). */
  onSelect: (id: string, mode: 'toggle' | 'range') => void;
};

export interface SessionListItemProps {
  id: string;
  title: string;
  statusPill?: RailStatus;
  isPinned?: boolean;
  isActive?: boolean;
  folderId?: string | null;
  folders: { id: string; name: string }[];
  canAssign: boolean;
  groups: string[];
  sharedWith?: string[];
  assignedGroup?: string | null;
  selecting?: boolean;
  selected?: boolean;
  actions: SessionActions;
}

const DOT: Record<RailStatus, string> = {
  active: 'bg-emerald-500',
  stale: 'bg-[color:var(--amber)]',
  historical: 'bg-[color:var(--t3)]',
  draft: 'border border-[color:var(--t3)] bg-transparent opacity-70',
};

type Panel = null | 'delete' | 'share' | 'assign';

export function SessionListItem({
  id,
  title,
  statusPill,
  isPinned,
  isActive,
  folderId,
  folders,
  canAssign,
  groups,
  sharedWith,
  assignedGroup,
  selecting = false,
  selected = false,
  actions,
}: SessionListItemProps) {
  const menu = useRowMenu();
  const [editing, setEditing] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);

  function openPanel(next: Panel) {
    setTimeout(() => setPanel(next), 0);
  }

  return (
    <Popover open={panel !== null} onOpenChange={(open) => !open && setPanel(null)}>
      <PopoverAnchor asChild>
        <div
          ref={menu.rowRef}
          onContextMenu={editing || selecting ? undefined : menu.onContextMenu}
          className={cn(
            ROW_BASE,
            selected
              ? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)]'
              : isActive && !selecting
                ? ROW_ACTIVE
                : ROW_HOVER,
            (menu.open || panel) && !isActive && 'bg-[color:color-mix(in_oklab,var(--t1)_5%,transparent)]',
          )}
        >
          {editing ? (
            <div className="flex w-full items-center gap-2 px-2">
              <StatusDot status={statusPill} />
              <InlineRename
                value={title}
                label="Rename chat"
                onCommit={(next) => {
                  actions.onRename(id, next);
                  setEditing(false);
                }}
                onCancel={() => setEditing(false)}
              />
            </div>
          ) : (
            <button
              type="button"
              draggable={!selecting}
              onDragStart={(event) => {
                event.dataTransfer.setData(DRAG_TYPE, id);
                event.dataTransfer.effectAllowed = 'move';
              }}
              onClick={(event) => {
                if (event.shiftKey) actions.onSelect(id, 'range');
                else if (selecting || event.metaKey || event.ctrlKey) actions.onSelect(id, 'toggle');
                else actions.onOpen(id);
              }}
              onDoubleClick={() => {
                if (!selecting) setEditing(true);
              }}
              onKeyDown={(event) => {
                if (event.key === 'F2' && !selecting) {
                  event.preventDefault();
                  setEditing(true);
                }
              }}
              role={selecting ? 'checkbox' : undefined}
              aria-checked={selecting ? selected : undefined}
              aria-current={isActive && !selecting ? 'page' : undefined}
              title={title}
              className={cn(
                'flex h-full w-full min-w-0 items-center gap-2.5 rounded-lg pl-2.5 text-left outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--blue)]',
                selecting ? 'pr-2.5' : 'pr-9',
                isActive || selected ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)] group-hover:text-[color:var(--t1)]',
              )}
            >
              {selecting ? <SelectBox checked={selected} /> : <StatusDot status={statusPill} />}
              <span className="min-w-0 flex-1 truncate">{title}</span>
            </button>
          )}

          {editing || selecting ? null : <RowKebab menu={menu} label={`More actions for ${title}`} />}

          <RowMenu menu={menu}>
            <DropdownMenuItem onSelect={() => setEditing(true)}>
              <Pencil aria-hidden />
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => actions.onSelect(id, 'toggle')}>
              <CheckSquare aria-hidden />
              Select
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openPanel('share')}>
              <Share2 aria-hidden />
              Share
            </DropdownMenuItem>
            {canAssign ? (
              <DropdownMenuItem onSelect={() => openPanel('assign')}>
                <UsersRound aria-hidden />
                Assign to group
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <FolderInput aria-hidden />
                Move to library
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-52 text-[13px]">
                {folders.map((folder) => (
                  <DropdownMenuItem
                    key={folder.id}
                    disabled={folder.id === folderId && !isPinned}
                    onSelect={() => actions.onMove(id, folder.id)}
                  >
                    {folder.id === folderId ? <Check aria-hidden /> : <span className="size-4" aria-hidden />}
                    <span className="truncate">{folder.name}</span>
                  </DropdownMenuItem>
                ))}
                {folders.length ? <DropdownMenuSeparator /> : null}
                {folderId ? (
                  <DropdownMenuItem onSelect={() => actions.onMove(id, null)}>
                    <FolderMinus aria-hidden />
                    Remove from library
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onSelect={() => actions.onMoveToNewFolder(id)}>
                  <FolderPlus aria-hidden />
                  New library
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem onSelect={() => actions.onTogglePin(id)}>
              {isPinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
              {isPinned ? 'Unpin' : 'Pin'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => openPanel('delete')}>
              <Trash2 aria-hidden />
              Delete
            </DropdownMenuItem>
          </RowMenu>
        </div>
      </PopoverAnchor>

      <PopoverContent
        side="bottom"
        align="end"
        className="w-72 bg-[var(--s1)] text-[13px] text-[color:var(--t1)]"
        onOpenAutoFocus={(event) => {
          if (panel === 'delete') event.preventDefault();
        }}
      >
        {panel === 'delete' ? (
          <DeleteConfirm
            onCancel={() => setPanel(null)}
            onConfirm={() => {
              setPanel(null);
              actions.onDelete(id);
            }}
          />
        ) : null}
        {panel === 'share' || panel === 'assign' ? (
          <SharePanel
            initial={panel}
            canAssign={canAssign}
            groups={groups}
            sharedWith={sharedWith ?? []}
            assignedGroup={assignedGroup ?? null}
            onCancel={() => setPanel(null)}
            onShare={(teammate) => {
              actions.onShare(id, teammate);
              setPanel(null);
            }}
            onAssign={(group) => {
              actions.onAssign(id, group);
              setPanel(null);
            }}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function SelectBox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] ring-1 transition-colors',
        checked ? 'bg-[var(--blue)] text-white ring-[color:var(--blue)]' : 'ring-[color:var(--t3)]',
      )}
    >
      {checked ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
    </span>
  );
}

function StatusDot({ status }: { status?: RailStatus }) {
  if (!status) return null;
  return (
    <span
      role="img"
      aria-label={RAIL_STATUS_LABEL[status]}
      title={RAIL_STATUS_LABEL[status]}
      className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT[status])}
    />
  );
}

export function DeleteConfirm({
  message = 'Delete this chat? Your practice history stays saved.',
  confirmLabel = 'Delete',
  onCancel,
  onConfirm,
}: {
  message?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="leading-relaxed">{message}</p>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-7 rounded-md px-2.5 text-[color:var(--t2)] hover:bg-[var(--s2)] hover:text-[color:var(--t1)]"
        >
          Cancel
        </button>
        <button
          type="button"
          autoFocus
          onClick={onConfirm}
          className="h-7 rounded-md bg-destructive px-2.5 font-medium text-white hover:opacity-90"
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}

function SharePanel({
  initial,
  canAssign,
  groups,
  sharedWith,
  assignedGroup,
  onCancel,
  onShare,
  onAssign,
}: {
  initial: 'share' | 'assign';
  canAssign: boolean;
  groups: string[];
  sharedWith: string[];
  assignedGroup: string | null;
  onCancel: () => void;
  onShare: (teammate: string) => void;
  onAssign: (group: string) => void;
}) {
  const [mode, setMode] = useState<'teammate' | 'assign'>(initial === 'assign' && canAssign ? 'assign' : 'teammate');
  const [value, setValue] = useState('');

  useEffect(() => setValue(''), [mode]);

  const listId = `share-groups-${mode}`;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!value.trim()) return;
        if (mode === 'teammate') onShare(value);
        else onAssign(value);
      }}
    >
      <p className="font-medium">Share this chat</p>
      <div role="radiogroup" aria-label="Share mode" className="flex flex-col gap-1.5">
        <ModeOption checked={mode === 'teammate'} onSelect={() => setMode('teammate')} label="Share with a teammate" />
        {canAssign ? (
          <ModeOption checked={mode === 'assign'} onSelect={() => setMode('assign')} label="Assign to group" />
        ) : null}
      </div>
      <input
        autoFocus
        value={value}
        onChange={(event) => setValue(event.target.value)}
        list={mode === 'assign' && groups.length ? listId : undefined}
        placeholder={mode === 'teammate' ? 'Teammate name or email' : 'Group name'}
        aria-label={mode === 'teammate' ? 'Teammate name or email' : 'Group name'}
        className="h-8 rounded-md bg-[var(--bg)] px-2 outline-none ring-1 ring-[color:var(--line)] focus:ring-[color:var(--blue)]"
      />
      {mode === 'assign' && groups.length ? (
        <datalist id={listId}>
          {groups.map((group) => (
            <option key={group} value={group} />
          ))}
        </datalist>
      ) : null}
      {mode === 'teammate' && sharedWith.length ? (
        <p className="truncate text-xs text-[color:var(--t3)]" title={sharedWith.join(', ')}>
          Shared with {sharedWith.join(', ')}
        </p>
      ) : null}
      {mode === 'assign' && assignedGroup ? (
        <p className="truncate text-xs text-[color:var(--t3)]">Assigned to {assignedGroup}</p>
      ) : null}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-7 rounded-md px-2.5 text-[color:var(--t2)] hover:bg-[var(--s2)] hover:text-[color:var(--t1)]"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!value.trim()}
          className="h-7 rounded-md bg-[var(--blue)] px-2.5 font-medium text-white disabled:opacity-40"
        >
          {mode === 'teammate' ? 'Share' : 'Assign'}
        </button>
      </div>
    </form>
  );
}

function ModeOption({ checked, onSelect, label }: { checked: boolean; onSelect: () => void; label: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className="flex items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-[var(--s2)]"
    >
      <span
        className={cn(
          'flex h-3.5 w-3.5 items-center justify-center rounded-full ring-1',
          checked ? 'ring-[color:var(--blue)]' : 'ring-[color:var(--t3)]',
        )}
      >
        {checked ? <span className="h-1.5 w-1.5 rounded-full bg-[var(--blue)]" /> : null}
      </span>
      {label}
    </button>
  );
}
