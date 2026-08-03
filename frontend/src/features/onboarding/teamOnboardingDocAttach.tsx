'use client';

import type { Ref, RefObject } from 'react';
import { FileText, Paperclip, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Extensions accepted for onboarding source documents (Docling handles the richer set). */
export const TEAM_ONBOARDING_ACCEPTED_EXTENSIONS = [
  'pdf', 'docx', 'pptx', 'ppt', 'xlsx', 'html', 'htm',
  'png', 'jpg', 'jpeg', 'tiff', 'tif', 'bmp', 'gif',
] as const;

const _EXT_RE = new RegExp(`\\.(${TEAM_ONBOARDING_ACCEPTED_EXTENSIONS.join('|')})$`, 'i');

/** True when a filename has an accepted onboarding document extension. */
export function isAcceptedOnboardingDoc(filename: string): boolean {
  return _EXT_RE.test(filename);
}

export const TEAM_ONBOARDING_DOC_ACCEPT = [
  ...TEAM_ONBOARDING_ACCEPTED_EXTENSIONS.map((e) => `.${e}`),
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/html',
  'image/*',
].join(',');

export function TeamOnboardingHiddenDocInput({
  inputRef,
  onAddFiles,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  onAddFiles: (files: FileList | null) => void;
}) {
  return (
    <input
      ref={inputRef as Ref<HTMLInputElement>}
      type="file"
      multiple
      accept={TEAM_ONBOARDING_DOC_ACCEPT}
      className="sr-only"
      onChange={(e) => {
        onAddFiles(e.target.files);
        e.target.value = '';
      }}
    />
  );
}

/** Paperclip for single-line fields (input / select). */
export function TeamOnboardingAttachInlineInput({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'absolute right-2.5 top-1/2 z-[1] -translate-y-1/2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--onb-blue)]/40',
        className,
      )}
      aria-label="Attach file"
      title="Upload PDF or DOCX"
    >
      <Paperclip className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

/** Paperclip for textareas , bottom-right when floating, or inline inside expandable fields. */
export function TeamOnboardingAttachInlineTextarea({
  onClick,
  inline = false,
}: {
  onClick: () => void;
  inline?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'z-[1] inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--onb-blue)]/40',
        inline ? 'relative' : 'absolute bottom-2.5 right-2.5',
      )}
      aria-label="Attach file"
      title="Upload PDF or DOCX"
    >
      <Paperclip className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

export function TeamOnboardingDocChips({
  docFiles,
  onRemoveDoc,
  docUploadError,
}: {
  docFiles: { id: string; file: File }[];
  onRemoveDoc: (id: string) => void;
  docUploadError: string | null;
}) {
  return (
    <div className="mt-3 space-y-2">
      {docUploadError ? (
        <p className="text-[11px] text-red-400/90" role="alert">
          {docUploadError}
        </p>
      ) : null}
      {docFiles.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {docFiles.map(({ id, file }) => (
            <span
              key={id}
              className="inline-flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-[11px] text-[color:var(--t1)]"
            >
              <FileText className="h-3 w-3 shrink-0 text-[color:var(--t2)]" aria-hidden />
              <span className="max-w-[140px] truncate sm:max-w-[180px]">{file.name}</span>
              <button
                type="button"
                onClick={() => onRemoveDoc(id)}
                className="ml-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:text-red-400"
                aria-label={`Remove ${file.name}`}
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
      <p className="text-[11px] text-[color:var(--t3)]">
        <Paperclip className="mr-0.5 inline h-3 w-3 align-text-bottom" aria-hidden />
        Attach PDF, Word, PowerPoint, Excel, or images from any question , we read them to pre-fill your answers.
      </p>
    </div>
  );
}

/** Extra right padding for inputs with inline attach. */
export const teamOnboardingInputAttachPad = 'pr-11';

/** Extra bottom padding for textareas with corner attach. */
export const teamOnboardingTextareaAttachPad = 'pb-10';
