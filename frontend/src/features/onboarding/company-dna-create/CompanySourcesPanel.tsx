'use client';

import { useState, type MutableRefObject, type ReactNode } from 'react';
import { ExternalLink, FileText, Loader2, Paperclip, Plus, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbFieldHelp, onbFieldLabel, onbInputCls } from '@/app/onboarding/onboardingBlockTheme';
import { OnboardingExpandableTextField } from '@/features/onboarding/OnboardingExpandableTextField';

type Props = {
  primaryUrl: string;
  onPrimaryUrlChange: (v: string) => void;
  websiteError?: string | null;
  linkedUrls: string[];
  urlDraft: string;
  onUrlDraftChange: (v: string) => void;
  onAddLinkedUrl: () => void;
  onRemoveLinkedUrl: (u: string) => void;
  docFiles: { id: string; file: File }[];
  docUploadError: string | null;
  fileInputRef: MutableRefObject<HTMLInputElement | null>;
  onAddDocFiles: (files: FileList | null) => void;
  onRemoveDocFile: (id: string) => void;
  extraNotes: string;
  onExtraNotesChange: (v: string) => void;
  analyzing?: boolean;
  analyzeMessage?: string | null;
  showAnalyzingStatus?: boolean;
  density?: 'default' | 'compact';
  showFooterHint?: boolean;
  variant?: 'default' | 'entry';
  middleSlot?: ReactNode;
};

function embInputCls(hasError: boolean) {
  return cn(
    'w-full min-h-[48px] rounded-2xl bg-[color:var(--s3)] px-4 py-3 text-[15px] font-normal leading-snug text-[color:var(--t1)]',
    'shadow-none ring-1 ring-[color:rgba(255,255,255,0.06)]',
    'placeholder:text-[color:color-mix(in_oklab,var(--t3)_88%,var(--t2)_12%)]',
    'outline-none transition-[background-color,ring-color] duration-200',
    'focus-visible:bg-[color:var(--s4)] focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_30%,transparent)]',
    hasError ? 'ring-2 ring-[color:color-mix(in_oklab,var(--r)_55%,transparent)]' : '',
  );
}

function OptionalBadge() {
  return (
    <span className="ml-2 rounded-full bg-[color:var(--s3)] px-2 py-0.5 text-[11px] font-medium normal-case tracking-normal text-[color:var(--t3)]">
      Optional
    </span>
  );
}

function EntryField({
  label,
  hint,
  optional,
  children,
}: {
  label: string;
  hint?: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2.5">
      <div>
        <h3 className={onbFieldLabel}>
          {label}
          {optional ? <OptionalBadge /> : null}
        </h3>
        {hint ? <p className={cn(onbFieldHelp, 'mt-1')}>{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function UrlChipList({ urls, onRemove }: { urls: string[]; onRemove: (u: string) => void }) {
  if (urls.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2 pt-1">
      {urls.map((u) => (
        <li
          key={u}
          className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] py-1 pl-2.5 pr-1 text-[12px]"
        >
          <ExternalLink className="h-3 w-3 shrink-0 text-[color:var(--onb-blue)]" aria-hidden />
          <span className="min-w-0 max-w-[240px] truncate text-[color:var(--t1)]">{u}</span>
          <button
            type="button"
            onClick={() => onRemove(u)}
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] hover:bg-[color:var(--s3)] hover:text-[color:var(--r)]"
            aria-label={`Remove ${u}`}
          >
            <X className="h-3 w-3" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function FileChipList({
  files,
  onRemove,
}: {
  files: { id: string; file: File }[];
  onRemove: (id: string) => void;
}) {
  if (files.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2 pt-1">
      {files.map(({ id, file }) => (
        <li
          key={id}
          className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] py-1 pl-2.5 pr-1 text-[12px]"
        >
          <FileText className="h-3 w-3 shrink-0 text-[color:var(--t2)]" aria-hidden />
          <span className="min-w-0 max-w-[200px] truncate text-[color:var(--t1)]">{file.name}</span>
          <button
            type="button"
            onClick={() => onRemove(id)}
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] hover:bg-[color:var(--s3)] hover:text-[color:var(--r)]"
            aria-label={`Remove ${file.name}`}
          >
            <X className="h-3 w-3" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function CompanySourcesPanel({
  primaryUrl,
  onPrimaryUrlChange,
  websiteError,
  linkedUrls,
  urlDraft,
  onUrlDraftChange,
  onAddLinkedUrl,
  onRemoveLinkedUrl,
  docFiles,
  docUploadError,
  fileInputRef,
  onAddDocFiles,
  onRemoveDocFile,
  extraNotes,
  onExtraNotesChange,
  analyzing,
  analyzeMessage,
  showAnalyzingStatus = true,
  density = 'default',
  showFooterHint = true,
  variant = 'default',
  middleSlot,
}: Props) {
  const [dragOver, setDragOver] = useState(false);
  const compact = density === 'compact';
  const entry = variant === 'entry';
  const inputCls = entry ? onbInputCls : embInputCls;

  if (entry) {
    return (
      <div className="flex flex-col gap-8">
        <EntryField label="Company website" hint="Your main site — we use it to learn your business.">
          <input
            id="emb-primary-site"
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder="https://yourcompany.com"
            value={primaryUrl}
            onChange={(e) => onPrimaryUrlChange(e.target.value)}
            className={cn(inputCls(!!websiteError), 'min-h-[46px]')}
          />
          {websiteError ? (
            <p role="alert" className="text-[12px] text-[color:var(--r)]">
              {websiteError}
            </p>
          ) : null}
        </EntryField>

        <EntryField
          label="More sources"
          hint="Extra pages or files that help us understand your offer."
          optional
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  id="emb-extra-url"
                  type="url"
                  inputMode="url"
                  placeholder="Pricing, blog, LinkedIn…"
                  value={urlDraft}
                  onChange={(e) => onUrlDraftChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      onAddLinkedUrl();
                    }
                  }}
                  className={cn(inputCls(false), 'min-h-[42px] flex-1 text-[14px]')}
                />
                <button
                  type="button"
                  onClick={onAddLinkedUrl}
                  aria-label="Add URL"
                  className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
                >
                  <Plus className="h-4 w-4" aria-hidden />
                </button>
              </div>
              <UrlChipList urls={linkedUrls} onRemove={onRemoveLinkedUrl} />
            </div>

            <div className="space-y-2">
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
                  'flex h-[42px] items-center justify-between gap-2 rounded-[10px] border border-dashed px-3 transition-colors',
                  dragOver
                    ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue-soft)]'
                    : 'border-[color:var(--line2)] bg-[color:var(--s2)]/60',
                )}
              >
                <span className="truncate text-[13px] text-[color:var(--t2)]">Drop PDF or DOCX</span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-medium text-[color:var(--onb-blue)] hover:bg-[color:var(--onb-blue-soft)]"
                >
                  <Paperclip className="h-3 w-3" aria-hidden />
                  Browse
                </button>
              </div>
              {docUploadError ? (
                <p role="alert" className="text-[12px] text-[color:var(--r)]">
                  {docUploadError}
                </p>
              ) : null}
              <FileChipList files={docFiles} onRemove={onRemoveDocFile} />
            </div>
          </div>
        </EntryField>

        {middleSlot ? middleSlot : null}

        <EntryField
          label="Context for our AI"
          hint="Regions, buyers, or positioning not on your site."
          optional
        >
          <OnboardingExpandableTextField
            id="emb-source-notes"
            value={extraNotes}
            onChange={onExtraNotesChange}
            placeholder="e.g. We sell to property managers in Texas and Florida…"
            modalTitle="Context for our AI"
            modalDescription="Share regions, product lines, buyer types, or positioning notes that are not on your website."
            previewLines={2}
          />
        </EntryField>

        {showAnalyzingStatus && analyzing ? (
          <p className="flex items-center gap-2 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-3 py-2.5 text-[12px] text-[color:var(--t2)]">
            <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
            Reading your sources and preparing suggested answers…
          </p>
        ) : analyzeMessage ? (
          <p className="rounded-xl border border-[color:var(--color-success-border)] bg-[color:var(--color-success-ghost)] px-3 py-2.5 text-[12px] leading-relaxed text-[color:var(--color-success)]">
            {analyzeMessage}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col', compact ? 'gap-3.5' : 'gap-5')}>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="emb-primary-site" className="text-[13px] font-medium text-black dark:text-[color:var(--t1)]">
          Primary website
        </label>
        <input
          id="emb-primary-site"
          type="url"
          inputMode="url"
          autoComplete="url"
          placeholder="https://yourcompany.com"
          value={primaryUrl}
          onChange={(e) => onPrimaryUrlChange(e.target.value)}
          className={cn(inputCls(!!websiteError), compact && 'min-h-[42px] py-2.5 text-[14px]')}
        />
        {websiteError ? (
          <p role="alert" className="text-[11px] text-[color:var(--r)]">
            {websiteError}
          </p>
        ) : compact ? null : (
          <p className="text-[11px] leading-relaxed text-[color:var(--t2)]">
            We scrape public pages to learn your product, buyers, and positioning.
          </p>
        )}
      </div>

      <div className={cn(compact && 'grid gap-3.5 sm:grid-cols-2 sm:items-start')}>
        <div className="flex flex-col gap-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-black dark:text-[color:var(--t1)]">
            Extra URLs
            <span className="ml-1.5 text-[10px] font-normal normal-case tracking-normal text-[color:var(--t3)]">
              optional
            </span>
          </p>
          <div className="flex gap-2">
            <input
              type="url"
              inputMode="url"
              placeholder="blog, pricing page, LinkedIn…"
              value={urlDraft}
              onChange={(e) => onUrlDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onAddLinkedUrl();
                }
              }}
              className={cn(inputCls(false), 'min-h-[40px] flex-1 text-[14px]')}
            />
            <button
              type="button"
              onClick={onAddLinkedUrl}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl bg-[color:var(--s3)] px-3 text-[13px] font-semibold text-[color:var(--t1)] ring-1 ring-[color:rgba(255,255,255,0.08)] transition-colors hover:bg-[color:var(--s4)]"
            >
              <Plus className="h-4 w-4" aria-hidden />
              Add
            </button>
          </div>
          <UrlChipList urls={linkedUrls} onRemove={onRemoveLinkedUrl} />
        </div>

        <div className="flex flex-col gap-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-black dark:text-[color:var(--t1)]">
            Documents
            <span className="ml-1.5 text-[10px] font-normal normal-case tracking-normal text-[color:var(--t3)]">
              PDF or DOCX
            </span>
          </p>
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
              'flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-3 text-center transition-colors',
              compact ? 'py-4' : 'rounded-2xl px-4 py-8 gap-2',
              dragOver
                ? 'border-[color:var(--color-primary)] bg-[color:var(--color-primary-ghost)]'
                : 'border-[color:var(--line2)] bg-[color:var(--s3)]/40',
            )}
          >
            <Upload className={cn('text-[color:var(--t3)]', compact ? 'h-5 w-5' : 'h-6 w-6')} aria-hidden />
            <p className={cn('font-medium text-[color:var(--t1)]', compact ? 'text-[12px]' : 'text-[13px]')}>
              {compact ? 'Drop files or browse' : 'Drop pitch decks, one-pagers, or battle cards'}
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--s4)] px-3 py-1 text-[11px] font-semibold text-[color:var(--t1)] ring-1 ring-[color:rgba(255,255,255,0.08)] hover:bg-[color:var(--s3)]"
            >
              <Paperclip className="h-3 w-3" aria-hidden />
              Browse files
            </button>
          </div>
          {docUploadError ? (
            <p role="alert" className="text-[11px] text-[color:var(--r)]">
              {docUploadError}
            </p>
          ) : null}
          <FileChipList files={docFiles} onRemove={onRemoveDocFile} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="emb-source-notes-default" className="text-[13px] font-medium text-black dark:text-[color:var(--t1)]">
          Anything else we should know?
          <span className="ml-1.5 text-[11px] font-normal text-[color:var(--t3)]">optional</span>
        </label>
        <OnboardingExpandableTextField
          id="emb-source-notes-default"
          value={extraNotes}
          onChange={onExtraNotesChange}
          placeholder="Regions you sell in, product lines, positioning notes…"
          modalTitle="Additional context"
          modalDescription="Anything we should know that is not on your website or documents."
          previewLines={2}
        />
      </div>

      {showAnalyzingStatus && analyzing ? (
        <p className="flex items-center gap-2 rounded-xl border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2.5 text-[12px] text-[color:var(--t2)]">
          <Loader2 className="size-3.5 animate-spin shrink-0" aria-hidden />
          Reading your sources and preparing suggested answers…
        </p>
      ) : analyzeMessage ? (
        <p className="rounded-xl border border-[color:var(--color-success-border)] bg-[color:var(--color-success-ghost)] px-3 py-2.5 text-[12px] leading-relaxed text-[color:var(--color-success)]">
          {analyzeMessage}
        </p>
      ) : showFooterHint ? (
        <p className="text-[11px] leading-relaxed text-[color:var(--t3)]">
          Add at least one source — website, URL, document, or a short note. We use these to suggest answers in the
          next steps. You can always edit or skip suggestions.
        </p>
      ) : null}
    </div>
  );
}
