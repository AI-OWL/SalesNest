'use client';

import { FileText, Folder, Plus, X } from 'lucide-react';
import type { DeskFile } from '@/features/open-house/desk/model';

function size(chars: number): string {
  if (chars >= 1000) return `${Math.round(chars / 1000)}k characters`;
  return `${chars} characters`;
}

/** What this chat can draw on: its own files plus its library's files. */
export function ChatFilesPane({
  chatFiles,
  libraryName,
  libraryFiles,
  onAdd,
  onRemove,
}: {
  chatFiles: DeskFile[];
  libraryName: string | null;
  libraryFiles: DeskFile[];
  onAdd: () => void;
  onRemove: (file: DeskFile) => void;
}) {
  return (
    <div className="flex flex-col gap-6 px-2 py-3">
      <p className="text-xs leading-relaxed text-[color:var(--t3)]">
        Each message searches these files and sends only the most relevant passages to the model.
      </p>
      <section>
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-[13px] font-medium">In this chat</h3>
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1 text-xs text-[color:var(--blue)] hover:underline"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add files
          </button>
        </div>
        {chatFiles.length === 0 ? (
          <p className="py-1 text-xs text-[color:var(--t3)]">No files yet. Attach one from the message box.</p>
        ) : (
          <ul>
            {chatFiles.map((file) => (
              <FileRow key={file.id} file={file} onRemove={() => onRemove(file)} />
            ))}
          </ul>
        )}
      </section>
      {libraryName ? (
        <section>
          <h3 className="mb-1 flex items-center gap-1.5 text-[13px] font-medium">
            <Folder className="h-3.5 w-3.5 text-[color:var(--t3)]" aria-hidden />
            From {libraryName}
          </h3>
          {libraryFiles.length === 0 ? (
            <p className="py-1 text-xs text-[color:var(--t3)]">This library has no files. Add them from its menu in Chats.</p>
          ) : (
            <ul>
              {libraryFiles.map((file) => (
                <FileRow key={file.id} file={file} />
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

function FileRow({ file, onRemove }: { file: DeskFile; onRemove?: () => void }) {
  return (
    <li className="group flex items-center gap-2.5 rounded-lg py-1.5 pl-1 pr-1 hover:bg-[color:color-mix(in_oklab,var(--t1)_5%,transparent)]">
      <FileText className="h-4 w-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px]" title={file.name}>
          {file.name}
        </span>
        <span className="block text-[11px] text-[color:var(--t3)]">
          {size(file.chars)} · {file.chunks} passages{file.searchable ? '' : ' · keyword match only'}
        </span>
      </span>
      {onRemove ? (
        <button
          type="button"
          aria-label={`Remove ${file.name}`}
          title="Remove file"
          onClick={onRemove}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[color:var(--t3)] opacity-0 hover:text-[color:var(--t1)] focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
    </li>
  );
}
