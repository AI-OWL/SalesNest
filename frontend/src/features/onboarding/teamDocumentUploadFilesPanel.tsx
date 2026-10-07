'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  Eye,
  FileSpreadsheet,
  FileText,
  FileType,
  ImageIcon,
  Loader2,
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

export type FilePreviewKind = 'image' | 'pdf' | 'html' | 'docx' | 'other';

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
  if (
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    /\.docx$/i.test(file.name)
  ) {
    return 'docx';
  }
  return 'other';
}

function FileTypeIcon({ file, className }: { file: File; className?: string }) {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const cls = cn('h-5 w-5', className);
  if (filePreviewKind(file) === 'image') return <ImageIcon className={cls} aria-hidden />;
  if (filePreviewKind(file) === 'pdf' || filePreviewKind(file) === 'docx') return <FileText className={cls} aria-hidden />;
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
      <div className="relative h-full w-full">
        <Image src={url} alt="" fill unoptimized className="object-cover" sizes="64px" />
      </div>
    );
  }

  return (
    <span className="flex h-full w-full items-center justify-center bg-[color:var(--s3)] text-[color:var(--onb-blue)]">
      <FileTypeIcon file={file} />
    </span>
  );
}

function DocxHtmlPreview({ file }: { file: File }) {
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setHtml(null);

    void (async () => {
      try {
        const mammoth = await import('mammoth');
        const arrayBuffer = await file.arrayBuffer();
        const { value } = await mammoth.convertToHtml({ arrayBuffer });
        if (cancelled) return;
        setHtml(value);
      } catch {
        if (!cancelled) setError('Could not render this Word document.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [file]);

  if (loading) {
    return (
      <div className="flex min-h-[280px] flex-1 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-[color:var(--t2)]" aria-label="Loading preview" />
      </div>
    );
  }

  if (error || !html) {
    return (
      <div className="flex min-h-[280px] flex-1 items-center justify-center px-6 text-center text-sn-sm text-[color:var(--t2)]">
        {error ?? 'Preview unavailable for this file.'}
      </div>
    );
  }

  return (
    <div
      className="min-h-[min(70vh,720px)] flex-1 overflow-auto bg-white p-6 text-sn-base leading-relaxed text-neutral-900 [&_h1]:mb-3 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_ol]:my-2 [&_ol]:list-decimal [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function UnsupportedPreviewFallback({
  file,
  url,
  onOpen,
}: {
  file: File;
  url: string | null;
  onOpen: () => void;
}) {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  let detail =
    'This file type cannot be previewed in the browser, but it will still be processed when you submit.';
  if (['ppt', 'pptx'].includes(ext)) {
    detail = 'PowerPoint files cannot be previewed here, but they will still be processed when you submit.';
  } else if (['xls', 'xlsx'].includes(ext)) {
    detail = 'Excel files cannot be previewed here, but they will still be processed when you submit.';
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--onb-blue)]">
        <FileTypeIcon file={file} className="h-7 w-7" />
      </span>
      <div className="max-w-sm space-y-1">
        <p className="text-sn-base font-medium text-[color:var(--t1)]">In browser preview unavailable</p>
        <p className="text-sn-sm leading-relaxed text-[color:var(--t3)]">{detail}</p>
      </div>
      {url ? (
        <button
          type="button"
          onClick={onOpen}
          className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-2 text-sn-sm font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
        >
          Download / open file
        </button>
      ) : null}
    </div>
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
          <DialogDescription className="text-sn-sm">
            {entry
              ? `${fileExtensionLabel(entryLabel(entry))} · ${formatUploadFileSize(entrySize(entry))}`
              : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--s2)]/40">
          {entry && file && kind === 'image' && url ? (
            <div className="flex min-h-[280px] flex-1 items-center justify-center overflow-auto p-4">
              <Image
                src={url}
                alt={file.name}
                width={1600}
                height={1200}
                unoptimized
                className="max-h-[min(70vh,720px)] max-w-full rounded-lg border border-[color:var(--line2)] object-contain shadow-sm"
                style={{ width: 'auto', height: 'auto', maxHeight: 'min(70vh, 720px)' }}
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

          {entry && file && kind === 'docx' ? <DocxHtmlPreview file={file} /> : null}

          {entry && file && kind === 'other' ? (
            <UnsupportedPreviewFallback file={file} url={url} onOpen={openInNewTab} />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

type UploadedDocumentsPanelProps = {
  files: UploadFileEntry[];
  onRemove: (id: string) => void;
  onPreview: (entry: UploadFileEntry) => void;
  /** Filenames the last ingest could not read; shown as "Not read", never as uploaded. */
  unreadableNames?: ReadonlySet<string>;
};

export function UploadedDocumentsPanel({
  files,
  onRemove,
  onPreview,
  unreadableNames,
}: UploadedDocumentsPanelProps) {
  if (files.length === 0) return null;

  return (
    <ul className="space-y-1">
      {files.map((entry) => {
        const prior = entryIsPrior(entry);
        const label = entryLabel(entry);
        const ext = fileExtensionLabel(label);
        const unreadable = Boolean(unreadableNames?.has(label));
        return (
          <li
            key={entry.id}
            className={cn(
              'flex items-center gap-2 rounded-lg border bg-[color:var(--s1)] px-2 py-1.5',
              unreadable ? 'border-amber-500/40' : 'border-[color:var(--line2)]',
            )}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[color:var(--s2)] text-[color:var(--onb-blue)]">
              {entry.file ? (
                <FileTypeIcon file={entry.file} className="h-3.5 w-3.5" />
              ) : (
                <FileText className="h-3.5 w-3.5" aria-hidden />
              )}
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sn-xs font-medium leading-tight text-[color:var(--t1)]">
                {label}
              </p>
              <p className="truncate text-sn-xs leading-tight text-[color:var(--t3)]">
                {formatUploadFileSize(entrySize(entry))}
                <span className="mx-1 text-[color:var(--line2)]">·</span>
                {ext}
                {unreadable ? (
                  <>
                    <span className="mx-1 text-[color:var(--line2)]">·</span>
                    <span className="font-medium text-amber-600 dark:text-amber-400">
                      Not read — not counted
                    </span>
                  </>
                ) : prior ? (
                  <>
                    <span className="mx-1 text-[color:var(--line2)]">·</span>
                    Previously uploaded
                  </>
                ) : null}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              {!prior ? (
                <button
                  type="button"
                  onClick={() => onPreview(entry)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--onb-blue)]"
                  aria-label={`Preview ${label}`}
                  title="Preview"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onRemove(entry.id)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
                aria-label={`Remove ${label}`}
                title="Remove"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function ScrollableUploadedDocumentsPanel({
  files,
  onRemove,
  onPreview,
  unreadableNames,
}: UploadedDocumentsPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showScrollHint, setShowScrollHint] = useState(false);

  const updateScrollHint = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const hasOverflow = el.scrollHeight - el.clientHeight > 6;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 6;
    setShowScrollHint(hasOverflow && !atBottom);
  }, []);

  useEffect(() => {
    updateScrollHint();
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(updateScrollHint);
    observer.observe(el);
    return () => observer.disconnect();
  }, [files, updateScrollHint]);

  if (files.length === 0) return null;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={updateScrollHint}
        className={cn(
          'min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1',
          '[scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[color:var(--line2)]',
        )}
      >
        <UploadedDocumentsPanel
          files={files}
          onRemove={onRemove}
          onPreview={onPreview}
          unreadableNames={unreadableNames}
        />
      </div>
      {showScrollHint ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[color:var(--s1)] via-[color:var(--s1)]/90 to-transparent"
        />
      ) : null}
    </div>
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
