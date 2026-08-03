'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { Check, Upload, X } from 'lucide-react';
import type { MutableRefObject } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export type DnaCreateKnowledgeModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  docFiles: { id: string; file: File }[];
  docUploadError: string | null;
  fileInputRef: MutableRefObject<HTMLInputElement | null>;
  onAddDocFiles: (files: FileList | null) => void;
  onRemoveDocFile: (id: string) => void;
  linkedUrls: string[];
  urlDraft: string;
  onUrlDraftChange: (v: string) => void;
  onAddLinkedUrl: () => void;
  onRemoveLinkedUrl: (u: string) => void;
  extraNotes: string;
  onExtraNotesChange: (v: string) => void;
};

type Tab = 'files' | 'urls' | 'note';

const tabBtn = (active: boolean) =>
  cn(
    'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
    active
      ? 'bg-[color:var(--s3)] text-[color:var(--t1)]'
      : 'text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
  );

export function DnaCreateKnowledgeModal({
  open,
  onOpenChange,
  docFiles,
  docUploadError,
  fileInputRef,
  onAddDocFiles,
  onRemoveDocFile,
  linkedUrls,
  urlDraft,
  onUrlDraftChange,
  onAddLinkedUrl,
  onRemoveLinkedUrl,
  extraNotes,
  onExtraNotesChange,
}: DnaCreateKnowledgeModalProps) {
  const [tab, setTab] = useState<Tab>('files');
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) setTab('files');
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      onClick={() => onOpenChange(false)}
      role="presentation"
    >
      <div
        className="flex max-h-[min(640px,85vh)] w-full max-w-[440px] flex-col overflow-hidden border"
        style={{
          background: 'var(--s1)',
          borderColor: 'var(--line2)',
          borderRadius: 12,
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dna-knowledge-modal-title"
      >
        <header className="flex shrink-0 items-start justify-between border-b px-[18px] py-4" style={{ borderColor: 'var(--line)' }}>
          <div className="min-w-0 pr-3">
            <h2 id="dna-knowledge-modal-title" className="font-semibold tracking-tight text-black dark:text-[color:var(--t1)]" style={{ fontSize: 14 }}>
              Add sources
            </h2>
            <p className="mt-1" style={{ fontSize: 11, color: 'var(--t3)' }}>
              PDFs, extra pages, and a short note , all optional. We merge them into your profile.
            </p>
          </div>
          <button
            type="button"
            className="inline-flex size-[22px] shrink-0 items-center justify-center border transition-colors"
            style={{ borderRadius: 5, borderColor: 'var(--line)', color: 'var(--t2)' }}
            aria-label="Close"
            onClick={() => onOpenChange(false)}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--s2)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            ×
          </button>
        </header>

        <div className="flex shrink-0 gap-1 border-b px-[14px] py-2" style={{ borderColor: 'var(--line)' }}>
          <button type="button" className={tabBtn(tab === 'files')} onClick={() => setTab('files')}>
            Files
          </button>
          <button type="button" className={tabBtn(tab === 'urls')} onClick={() => setTab('urls')}>
            URLs
          </button>
          <button type="button" className={tabBtn(tab === 'note')} onClick={() => setTab('note')}>
            Note
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-[18px]" style={{ scrollbarColor: 'var(--t3) var(--s2)' }}>
          {tab === 'files' ? (
            <div className="flex flex-col gap-3">
              <div
                role="presentation"
                onDragEnter={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  onAddDocFiles(e.dataTransfer.files);
                }}
                className={cn(
                  'border border-dashed py-6 text-center transition-colors',
                  dragOver ? 'border-[color:var(--color-primary-border)] bg-[color:var(--color-primary-ghost)]' : '',
                )}
                style={{
                  borderRadius: 8,
                  background: dragOver ? undefined : 'var(--s2)',
                  borderColor: dragOver ? undefined : 'var(--line2)',
                }}
              >
                <Upload className="mx-auto h-6 w-6 text-[color:var(--t3)]" strokeWidth={1.5} aria-hidden />
                <p className="mt-2 px-3 text-xs text-[color:var(--t2)]">Drop PDF or DOCX, or browse</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-2 h-8 rounded-lg border border-solid border-[color:var(--line)] text-xs text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Browse files
                </Button>
              </div>
              {docUploadError ? <p className="text-xs text-[color:var(--r)]">{docUploadError}</p> : null}
              <LayoutGroup>
                <motion.div layout className="flex flex-col gap-2">
                  <AnimatePresence initial={false} mode="popLayout">
                    {docFiles.map((d) => (
                      <motion.div
                        layout
                        key={d.id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.98 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                        className="flex h-10 w-full items-center gap-2 rounded-lg bg-[color:var(--color-primary)] px-3 text-[color:var(--color-primary-text)]"
                      >
                        <Check className="h-3.5 w-3.5 shrink-0 opacity-90" strokeWidth={2.5} aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-xs font-medium">{d.file.name}</span>
                        <button
                          type="button"
                          className="shrink-0 rounded p-1 text-[color:var(--color-primary-text)] opacity-80 hover:opacity-100"
                          aria-label={`Remove ${d.file.name}`}
                          onClick={() => onRemoveDocFile(d.id)}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </motion.div>
              </LayoutGroup>
            </div>
          ) : null}

          {tab === 'urls' ? (
            <div className="flex flex-col gap-3">
              <p className="text-xs leading-relaxed text-[color:var(--t2)]">
                Add marketing pages, docs sites, or anything public we should read beyond your main website.
              </p>
              <div className="flex gap-2">
                <Input
                  inputMode="url"
                  placeholder="https://"
                  value={urlDraft}
                  onChange={(e) => onUrlDraftChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onAddLinkedUrl();
                    }
                  }}
                  className="h-10 flex-1 rounded-lg border border-solid border-[color:var(--line)] bg-[color:var(--s2)] text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)]"
                />
                <Button
                  type="button"
                  variant="ghost"
                  className="h-10 shrink-0 rounded-lg border border-solid border-[color:var(--line)] px-3 text-xs text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                  onClick={() => onAddLinkedUrl()}
                >
                  Add
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <AnimatePresence initial={false} mode="popLayout">
                  {linkedUrls.map((u) => (
                    <motion.span
                      key={u}
                      layout
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      className="inline-flex max-w-full items-center gap-1 rounded-full border-y border-r border-solid border-[color:var(--line)] border-l-[2px] border-l-[color:var(--dna-url-chip-border-accent)] bg-[color:var(--dna-url-chip-bg)] py-1 pl-2.5 pr-1 text-xs text-[color:var(--t1)]"
                    >
                      <span className="max-w-[240px] truncate">{u.replace(/^https?:\/\//, '')}</span>
                      <button
                        type="button"
                        className="rounded-full p-0.5 text-[color:var(--t2)] hover:text-[color:var(--t1)]"
                        aria-label={`Remove ${u}`}
                        onClick={() => onRemoveLinkedUrl(u)}
                      >
                        <X className="h-3 w-3" aria-hidden />
                      </button>
                    </motion.span>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          ) : null}

          {tab === 'note' ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="dna-knowledge-note" className="text-xs font-medium text-[color:var(--t2)]">
                Short context
              </Label>
              <textarea
                id="dna-knowledge-note"
                rows={6}
                value={extraNotes}
                onChange={(e) => onExtraNotesChange(e.target.value)}
                placeholder="Positioning, ICP, objections , optional."
                className="box-border min-h-[120px] w-full resize-none rounded-lg border border-solid border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2.5 text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] outline-none focus-visible:border-[color:var(--line2)] focus-visible:ring-1 focus-visible:ring-[color:var(--line2)]"
                style={{ scrollbarColor: 'var(--t3) var(--s2)' }}
              />
            </div>
          ) : null}
        </div>

        <footer className="shrink-0 border-t px-[18px] py-3" style={{ borderColor: 'var(--line)' }}>
          <Button
            type="button"
            className="h-10 w-full rounded-lg text-sm font-semibold text-[color:var(--color-primary-text)]"
            style={{ background: 'var(--color-primary)' }}
            onClick={() => onOpenChange(false)}
          >
            Done
          </Button>
        </footer>
      </div>
    </div>
  );
}
