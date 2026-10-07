'use client';

import { useRef, useState, type ReactNode } from 'react';
import { ChevronRight, FileText, Folder, FolderOpen, Inbox, Loader2, Pencil, Trash2, Upload, X } from 'lucide-react';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import type { DeskFile } from '@/features/open-house/desk/model';
import { cn } from '@/lib/utils';
import { DRAG_TYPE, InlineRename, ROW_BASE, ROW_HOVER, RowKebab, RowMenu, useRowMenu } from './RowMenu';
import { DeleteConfirm } from './SessionListItem';

type Confirm = null | 'keep' | 'all';

export const FILE_ACCEPT = '.pdf,.docx,.txt,.md,.csv,text/plain';

/** A library: a folder of chats plus files that every chat inside it can draw on. */
export function FolderRow({
  id,
  name,
  count,
  open,
  renaming,
  files,
  uploading,
  onToggle,
  onStartRename,
  onRename,
  onCancelRename,
  onDelete,
  onDropChat,
  onAddFiles,
  onRemoveFile,
  children,
}: {
  id: string;
  name: string;
  count: number;
  open: boolean;
  renaming: boolean;
  files: DeskFile[];
  uploading: { key: string; name: string }[];
  onToggle: () => void;
  onStartRename: () => void;
  onRename: (name: string) => void;
  onCancelRename: () => void;
  onDelete: (withChats: boolean) => void;
  onDropChat: (chatId: string) => void;
  onAddFiles: (files: File[]) => void;
  onRemoveFile: (file: DeskFile) => void;
  children: ReactNode;
}) {
  const menu = useRowMenu();
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [dropping, setDropping] = useState(false);
  const Icon = open ? FolderOpen : Folder;
  const empty = count === 0 && files.length === 0 && uploading.length === 0;
  const meta = [count ? `${count}` : '', files.length ? `${files.length} file${files.length === 1 ? '' : 's'}` : '']
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      className={cn('rounded-lg', dropping && 'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] ring-1 ring-[color:var(--blue)]')}
      onDragOver={(event) => {
        const types = event.dataTransfer.types;
        if (!types.includes(DRAG_TYPE) && !types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = types.includes('Files') ? 'copy' : 'move';
        setDropping(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(event) => {
        setDropping(false);
        const chatId = event.dataTransfer.getData(DRAG_TYPE);
        const dropped = Array.from(event.dataTransfer.files ?? []);
        if (!chatId && !dropped.length) return;
        event.preventDefault();
        event.stopPropagation();
        if (chatId) onDropChat(chatId);
        else onAddFiles(dropped);
      }}
    >
      <input
        ref={fileRef}
        type="file"
        multiple
        accept={FILE_ACCEPT}
        className="hidden"
        onChange={(event) => {
          const picked = Array.from(event.target.files ?? []);
          if (picked.length) onAddFiles(picked);
          event.target.value = '';
        }}
      />
      <Popover open={confirm !== null} onOpenChange={(next) => !next && setConfirm(null)}>
        <PopoverAnchor asChild>
          <div
            ref={menu.rowRef}
            onContextMenu={renaming ? undefined : menu.onContextMenu}
            className={cn(ROW_BASE, ROW_HOVER, (menu.open || confirm) && 'bg-[color:color-mix(in_oklab,var(--t1)_5%,transparent)]')}
          >
            {renaming ? (
              <div className="flex w-full items-center gap-2 px-2">
                <Icon className="h-4 w-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                <InlineRename value={name} label="Rename library" onCommit={onRename} onCancel={onCancelRename} />
              </div>
            ) : (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`library-${id}`}
                onClick={onToggle}
                onDoubleClick={onStartRename}
                onKeyDown={(event) => {
                  if (event.key === 'F2') {
                    event.preventDefault();
                    onStartRename();
                  }
                }}
                title={name}
                className="flex h-full w-full min-w-0 items-center gap-2 rounded-lg pl-1.5 pr-9 text-left text-[color:var(--t2)] outline-none group-hover:text-[color:var(--t1)] focus-visible:ring-1 focus-visible:ring-[color:var(--blue)]"
              >
                <ChevronRight
                  className={cn('h-3.5 w-3.5 shrink-0 text-[color:var(--t3)] transition-transform duration-150', open && 'rotate-90')}
                  aria-hidden
                />
                <Icon className="h-4 w-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{name}</span>
                {uploading.length ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[color:var(--t3)]" aria-label="Reading files" />
                ) : meta ? (
                  <span className="shrink-0 text-[11px] tabular-nums text-[color:var(--t3)] group-hover:opacity-0">{meta}</span>
                ) : null}
              </button>
            )}

            {renaming ? null : <RowKebab menu={menu} label={`More actions for library ${name}`} />}

            <RowMenu menu={menu}>
              <DropdownMenuItem onSelect={() => fileRef.current?.click()}>
                <Upload aria-hidden />
                Add files
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onStartRename}>
                <Pencil aria-hidden />
                Rename
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setTimeout(() => setConfirm('keep'), 0)}>
                <Inbox aria-hidden />
                Delete library, keep chats
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => setTimeout(() => setConfirm('all'), 0)}>
                <Trash2 aria-hidden />
                Delete library and chats
              </DropdownMenuItem>
            </RowMenu>
          </div>
        </PopoverAnchor>
        <PopoverContent
          side="bottom"
          align="end"
          className="w-72 bg-[var(--s1)] text-[13px] text-[color:var(--t1)]"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <DeleteConfirm
            message={
              count === 0
                ? `Delete “${name}” and its files?`
                : confirm === 'all'
                  ? `Delete “${name}”, its files, and the ${count === 1 ? 'chat' : `${count} chats`} inside? Your practice history stays saved.`
                  : `Delete “${name}” and its files? Its chats move back to Chats.`
            }
            onCancel={() => setConfirm(null)}
            onConfirm={() => {
              const withChats = confirm === 'all';
              setConfirm(null);
              onDelete(withChats);
            }}
          />
        </PopoverContent>
      </Popover>

      {empty ? (
        <p className="pb-1.5 pl-[2.9rem] pr-2 text-xs text-[color:var(--t3)]">
          No chats or files yet.{' '}
          <button type="button" className="underline-offset-2 hover:text-[color:var(--t1)] hover:underline" onClick={() => fileRef.current?.click()}>
            Add files
          </button>
        </p>
      ) : null}
      {open && !empty ? (
        <div id={`library-${id}`} className="pb-1 pl-5">
          {children}
          {files.map((file) => (
            <div key={file.id} className={cn(ROW_BASE, ROW_HOVER, 'h-8 pl-2.5 pr-1 text-[13px] text-[color:var(--t3)]')}>
              <FileText className="mr-2.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate" title={file.name}>
                {file.name}
              </span>
              {!file.searchable ? <span className="mr-1 shrink-0 text-[10px]" title="Embeddings were unavailable, so this file is matched by keywords.">keywords</span> : null}
              <button
                type="button"
                aria-label={`Remove ${file.name} from library`}
                title="Remove file"
                onClick={() => onRemoveFile(file)}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md opacity-0 hover:bg-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] hover:text-[color:var(--t1)] focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          ))}
          {uploading.map((item) => (
            <div key={item.key} className="flex h-8 items-center gap-2.5 pl-2.5 text-[13px] text-[color:var(--t3)]">
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
              <span className="min-w-0 flex-1 truncate">Reading {item.name}…</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
