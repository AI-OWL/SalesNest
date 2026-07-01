'use client';

import { useEffect, useState } from 'react';
import {
  Eye,
  FileSpreadsheet,
  FileText,
  FileType,
  ImageIcon,
  Presentation,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export type UploadFileEntry = {
  id: string;
  file?: File;
  priorUpload?: {
    documentId: string;
    filename: string;
    sizeBytes: number;
  };
};

function entryLabel(entry: UploadFileEntry): string {
  return entry.file?.name ?? entry.priorUpload?.filename ?? 'Document';
}

function entrySize(entry: UploadFileEntry): number {
  return entry.file?.size ?? entry.priorUpload?.sizeBytes ?? 0;
}

function entryIsPrior(entry: UploadFileEntry): boolean {
  return Boolean(entry.priorUpload && !entry.file);
}

export type FilePreviewKind = 'image' | 'pdf' | 'html' | 'other';

export function formatUploadFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function fileExtensionLabel(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toUpperCase() : 'FILE';
}

export function filePreviewKind(file: File): FilePreviewKind {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (file.type === 'text/html' || /\.html?$/i.test(file.name)) return 'html';
  return 'other';
}

function FileTypeIcon({ file, className }: { file: File; className?: string }) {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const cls = cn('h-5 w-5', className);
  if (filePreviewKind(file) === 'image') return <ImageIcon className={cls} aria-hidden />;
  if (filePreviewKind(file) === 'pdf') return <FileText className={cls} aria-hidden />;
  if (['ppt', 'pptx'].includes(ext)) return <Presentation className={cls} aria-hidden />;
  if (['xls', 'xlsx'].includes(ext)) return <FileSpreadsheet className={cls} aria-hidden />;
  return <FileType className={cls} aria-hidden />;
}

function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

function FileThumbnail({ file }: { file: File }) {
  const url = useObjectUrl(file);
  const kind = filePreviewKind(file);

  if (kind === 'image' && url) {
    return (
      <img
        src={url}
        alt=""
        className="h-full w-full object-cover"
      />
    );
  }

  return (
    <span className="flex h-full w-full items-center justify-center bg-[color:var(--s3)] text-[color:var(--onb-blue)]">
      <FileTypeIcon file={file} />
    </span>
  );
}

function DocumentPreviewDialog({
  entry,
  onClose,
}: {
  entry: UploadFileEntry | null;
  onClose: () => void;
}) {
  const file = entry?.file ?? null;
  const url = useObjectUrl(file);
  const kind = file ? filePreviewKind(file) : 'other';

  const openInNewTab = () => {
    if (!url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <Dialog open={Boolean(file)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[min(88vh,900px)] w-[min(96vw,920px)] flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-[color:var(--line)] px-5 py-4 pr-12">
          <DialogTitle className="truncate text-base font-semibold">{entry ? entryLabel(entry) : ''}</DialogTitle>
          <DialogDescription className="text-[13px]">
            {entry
              ? `${fileExtensionLabel(entryLabel(entry))} · ${formatUploadFileSize(entrySize(entry))}`
              : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--s2)]/40">
          {entry && file && kind === 'image' && url ? (
            <div className="flex min-h-[280px] flex-1 items-center justify-center overflow-auto p-4">
              <img
                src={url}
                alt={file.name}
                className="max-h-[min(70vh,720px)] max-w-full rounded-lg border border-[color:var(--line2)] object-contain shadow-sm"
              />
            </div>
          ) : null}

          {entry && file && (kind === 'pdf' || kind === 'html') && url ? (
            <iframe
              title={`Preview ${file.name}`}
              src={url}
              className="min-h-[min(70vh,720px)] w-full flex-1 border-0 bg-white"
            />
          ) : null}

          {entry && file && kind === 'other' ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--onb-blue)]">
                <FileTypeIcon file={file} className="h-7 w-7" />
              </span>
              <div className="max-w-sm space-y-1">
                <p className="text-[14px] font-medium text-[color:var(--t1)]">In-browser preview unavailable</p>
                <p className="text-[13px] leading-relaxed text-[color:var(--t3)]">
                  Word, PowerPoint, and Excel files can&apos;t be previewed here, but they&apos;ll still be processed
                  when you submit.
                </p>
              </div>
              {url ? (
                <button
                  type="button"
                  onClick={openInNewTab}
                  className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-2 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
                >
                  Download / open file
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function UploadedDocumentsPanel({
  files,
  onRemove,
  onPreview,
}: {
  files: UploadFileEntry[];
  onRemove: (id: string) => void;
  onPreview: (entry: UploadFileEntry) => void;
}) {
  if (files.length === 0) return null;

  return (
    <ul className="space-y-2">
      {files.map((entry) => {
        const prior = entryIsPrior(entry);
        const label = entryLabel(entry);
        return (
        <li
          key={entry.id}
          className="group flex gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-2.5 transition-colors hover:border-[color:color-mix(in_oklab,var(--onb-blue)_28%,var(--line2)_72%)] hover:bg-[color:var(--s2)]/50"
        >
          <button
            type="button"
            onClick={() => !prior && onPreview(entry)}
            disabled={prior}
            className={cn(
              'relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] transition-opacity',
              !prior && 'hover:opacity-90',
            )}
            aria-label={prior ? label : `Preview ${label}`}
          >
            {entry.file ? (
              <FileThumbnail file={entry.file} />
            ) : (
              <span className="flex h-full w-full items-center justify-center bg-[color:var(--s3)] text-[color:var(--t2)]">
                <FileText className="h-5 w-5" aria-hidden />
              </span>
            )}
            {!prior ? (
              <span className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-opacity group-hover:bg-black/25 group-hover:opacity-100">
                <Eye className="h-4 w-4 text-white drop-shadow" aria-hidden />
              </span>
            ) : null}
          </button>

          <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
            <div className="flex min-w-0 items-start gap-2">
              <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-[color:var(--t1)]">
                {label}
              </p>
              <span className="shrink-0 rounded-md bg-[color:var(--onb-blue-soft)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--onb-blue)]">
                {fileExtensionLabel(label)}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-[color:var(--t3)]">{formatUploadFileSize(entrySize(entry))}</span>
              {prior ? (
                <span className="rounded-full bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[color:var(--t2)]">
                  Previously uploaded
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 self-start items-center gap-0.5">
            {!prior ? (
              <button
                type="button"
                onClick={() => onPreview(entry)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--t3)] transition-colors hover:bg-[color:var(--onb-blue-soft)] hover:text-[color:var(--onb-blue)]"
                aria-label={`Preview ${label}`}
                title="Preview"
              >
                <Eye className="h-4 w-4" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onRemove(entry.id)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              aria-label={`Remove ${label}`}
              title="Remove"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </li>
        );
      })}
    </ul>
  );
}

export function DocumentPreviewModal({
  entry,
  onClose,
}: {
  entry: UploadFileEntry | null;
  onClose: () => void;
}) {
  return <DocumentPreviewDialog entry={entry} onClose={onClose} />;
}
