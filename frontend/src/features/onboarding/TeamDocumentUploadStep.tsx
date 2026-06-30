'use client';

import { useCallback, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, FileText, Paperclip, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { onbCardShell, onbInputCls, onbWizardPrevBtn } from '@/app/onboarding/onboardingBlockTheme';
import {
  ONBOARDING_CONTENT_MAX_W,
  OnboardingCardFooter,
  OnboardingConfirmRow,
  OnboardingPageHeader,
} from '@/features/onboarding/onboardingStepChrome';
import {
  TEAM_ONBOARDING_DOC_ACCEPT,
  isAcceptedOnboardingDoc,
} from '@/features/onboarding/teamOnboardingDocAttach';
import {
  TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX,
  TEAM_DOCUMENT_UPLOAD_SECTIONS,
  type TeamDocumentUploadSectionId,
} from '@/features/onboarding/teamDocumentUploadSections';

export type SectionUploadFiles = Record<TeamDocumentUploadSectionId, { id: string; file: File }[]>;

type Props = {
  sectionFiles: SectionUploadFiles;
  onSectionFilesChange: (next: SectionUploadFiles) => void;
  extraNotes: string;
  onExtraNotesChange: (value: string) => void;
  confirmed: boolean;
  onConfirmedChange: (value: boolean) => void;
  activeTabIndex: number;
  onActiveTabIndexChange: (index: number) => void;
  visitedTabIndices: Set<number>;
  onTabVisited: (index: number) => void;
  onContinue: () => void;
};

function emptySectionFiles(): SectionUploadFiles {
  return TEAM_DOCUMENT_UPLOAD_SECTIONS.reduce(
    (acc, section) => {
      acc[section.id] = [];
      return acc;
    },
    {} as SectionUploadFiles,
  );
}

export function createEmptySectionUploadFiles(): SectionUploadFiles {
  return emptySectionFiles();
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function FileList({
  files,
  onRemove,
}: {
  files: { id: string; file: File }[];
  onRemove: (id: string) => void;
}) {
  if (files.length === 0) return null;
  return (
    <ul className="shrink-0 divide-y divide-[color:var(--line)] overflow-hidden rounded-lg border border-[color:var(--line2)]">
      {files.map(({ id, file }) => (
        <li key={id} className="flex items-center gap-3 bg-[color:var(--s2)]/30 px-3 py-2.5">
          <FileText className="h-4 w-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-[13px] text-[color:var(--t1)]">{file.name}</span>
          <span className="hidden shrink-0 text-[11px] text-[color:var(--t3)] sm:inline">
            {formatFileSize(file.size)}
          </span>
          <button
            type="button"
            onClick={() => onRemove(id)}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[color:var(--t3)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            aria-label={`Remove ${file.name}`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function TeamDocumentUploadStep({
  sectionFiles,
  onSectionFilesChange,
  extraNotes,
  onExtraNotesChange,
  confirmed,
  onConfirmedChange,
  activeTabIndex,
  onActiveTabIndexChange,
  visitedTabIndices,
  onTabVisited,
  onContinue,
}: Props) {
  const [docError, setDocError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeSection = TEAM_DOCUMENT_UPLOAD_SECTIONS[activeTabIndex];
  const ActiveIcon = activeSection.icon;
  const isLastTab = activeTabIndex === TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX;
  const activeFiles = sectionFiles[activeSection.id];
  const visitedLastTab = visitedTabIndices.has(TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX);
  const totalFiles = TEAM_DOCUMENT_UPLOAD_SECTIONS.reduce(
    (sum, s) => sum + (sectionFiles[s.id]?.length ?? 0),
    0,
  );

  const addFiles = useCallback(
    (files: FileList | null) => {
      setDocError(null);
      if (!files?.length) return;
      const additions: { id: string; file: File }[] = [];
      for (const file of Array.from(files)) {
        if (!isAcceptedOnboardingDoc(file.name)) {
          setDocError('Use PDF, Word, PowerPoint, Excel, HTML, or an image');
          continue;
        }
        additions.push({
          id: `${activeSection.id}-${file.name}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          file,
        });
      }
      if (!additions.length) return;
      onSectionFilesChange({
        ...sectionFiles,
        [activeSection.id]: [...sectionFiles[activeSection.id], ...additions],
      });
    },
    [activeSection.id, onSectionFilesChange, sectionFiles],
  );

  const removeFile = useCallback(
    (fileId: string) => {
      onSectionFilesChange({
        ...sectionFiles,
        [activeSection.id]: sectionFiles[activeSection.id].filter((f) => f.id !== fileId),
      });
    },
    [activeSection.id, onSectionFilesChange, sectionFiles],
  );

  const goToTab = (index: number) => {
    onActiveTabIndexChange(index);
    onTabVisited(index);
  };

  const goNext = () => {
    if (activeTabIndex < TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX) {
      goToTab(activeTabIndex + 1);
      return;
    }
    if (confirmed) onContinue();
  };

  const goPrev = () => {
    if (activeTabIndex > 0) goToTab(activeTabIndex - 1);
  };

  const sectionUploadCount = (sectionId: TeamDocumentUploadSectionId) =>
    sectionFiles[sectionId]?.length ?? 0;

  const canContinueFromLastTab = visitedLastTab && confirmed;

  return (
    <div className={cn('mx-auto flex h-full min-h-0 w-full flex-col gap-4', ONBOARDING_CONTENT_MAX_W)}>
      <OnboardingPageHeader
        title="Share your company knowledge"
        description="Upload documents for each topic below. We'll process them to build your Company DNA and workspace."
      />

      <div className={cn(onbCardShell, 'flex min-h-0 flex-1 flex-col overflow-hidden')}>
        <div className="shrink-0 border-b border-[color:var(--line)] px-6 pt-4 sm:px-9">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Topics
            </p>
            <p className="text-[12px] text-[color:var(--t3)]">
              {totalFiles} file{totalFiles === 1 ? '' : 's'} added
            </p>
          </div>
          <nav
            className="-mx-1 flex gap-1 overflow-x-auto pb-px"
            role="tablist"
            aria-label="Document sections"
          >
            {TEAM_DOCUMENT_UPLOAD_SECTIONS.map((section, index) => {
              const count = sectionUploadCount(section.id);
              const isActive = index === activeTabIndex;
              return (
                <button
                  key={section.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => goToTab(index)}
                  className={cn(
                    'relative shrink-0 px-3 pb-3 pt-1 text-[13px] font-medium transition-colors',
                    isActive
                      ? 'text-[color:var(--t1)]'
                      : 'text-[color:var(--t3)] hover:text-[color:var(--t2)]',
                  )}
                >
                  {section.shortLabel}
                  {count > 0 ? (
                    <span className="ml-1 text-[11px] text-[color:var(--onb-blue)]">({count})</span>
                  ) : null}
                  {isActive ? (
                    <span
                      className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-[color:var(--onb-blue)]"
                      aria-hidden
                    />
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div
          className="flex min-h-0 flex-1 flex-col gap-5 overflow-hidden px-6 py-5 sm:px-9 sm:py-6"
          role="tabpanel"
        >
          <div className="shrink-0 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-4 py-4 sm:px-5">
            <div className="flex gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--onb-blue)]">
                <ActiveIcon className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0 space-y-1">
                <p className="text-[14px] font-medium text-[color:var(--t1)]">{activeSection.title}</p>
                <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                  {activeSection.description}
                </p>
                <p className="text-[12px] text-[color:var(--t3)]">
                  {activeSection.documentHints.join(' · ')}
                </p>
              </div>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
            <p className="shrink-0 text-[12px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Upload files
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
                addFiles(e.dataTransfer.files);
              }}
              className={cn(
                'flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 transition-colors',
                isLastTab ? 'shrink-0 min-h-[7.5rem]' : 'min-h-0 flex-1',
                dragOver
                  ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue-soft)]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s2)]/40',
              )}
            >
              <Upload className="h-5 w-5 shrink-0 text-[color:var(--t3)]" aria-hidden />
              <p className="text-[14px] font-medium text-[color:var(--t1)]">Drop files here</p>
              <p className="text-[12px] text-[color:var(--t3)]">
                PDF, Word, PowerPoint, Excel, HTML, or images
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-1.5 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
              >
                <Paperclip className="h-3.5 w-3.5 text-[color:var(--onb-blue)]" aria-hidden />
                Choose files
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={TEAM_ONBOARDING_DOC_ACCEPT}
                className="sr-only"
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
            {docError ? (
              <p role="alert" className="shrink-0 text-[12px] text-[color:var(--r)]">
                {docError}
              </p>
            ) : null}
            <FileList files={activeFiles} onRemove={removeFile} />
            {isLastTab ? (
              <>
                <label htmlFor="onb-extra-notes" className="shrink-0 space-y-2">
                  <span className="block text-[14px] font-medium text-[color:var(--t1)]">
                    Notes <span className="font-normal text-[color:var(--t3)]">(optional)</span>
                  </span>
                  <textarea
                    id="onb-extra-notes"
                    value={extraNotes}
                    onChange={(e) => onExtraNotesChange(e.target.value)}
                    placeholder="Anything else we should know…"
                    rows={2}
                    className={cn(onbInputCls(false), 'min-h-[4.5rem] resize-none py-2.5')}
                  />
                </label>
                <OnboardingConfirmRow
                  id="onb-upload-confirm"
                  checked={confirmed}
                  disabled={!visitedLastTab}
                  onCheckedChange={onConfirmedChange}
                  title="I confirm I've shared what I can"
                  description={
                    visitedLastTab
                      ? 'You can add more documents later from Company DNA settings.'
                      : 'Review each topic above, then confirm to continue.'
                  }
                />
              </>
            ) : null}
          </div>
        </div>

        <OnboardingCardFooter>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[12px] text-[color:var(--t3)]">
              Topic {activeTabIndex + 1} of {TEAM_DOCUMENT_UPLOAD_SECTIONS.length} · optional per section
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={goPrev}
                disabled={activeTabIndex === 0}
                className={onbWizardPrevBtn}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Back
              </button>
              {isLastTab ? (
                <Button
                  type="button"
                  size="lg"
                  disabled={!canContinueFromLastTab}
                  className="h-11 w-full border-0 bg-[color:var(--onb-blue)] text-[15px] font-semibold text-white shadow-none hover:brightness-110 disabled:opacity-40 sm:w-auto sm:min-w-[10rem]"
                  onClick={goNext}
                >
                  Continue
                  <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="lg"
                  className="h-11 w-full border-0 bg-[color:var(--onb-blue)] text-[15px] font-semibold text-white shadow-none hover:brightness-110 sm:w-auto sm:min-w-[10rem]"
                  onClick={goNext}
                >
                  Next
                  <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                </Button>
              )}
            </div>
          </div>
        </OnboardingCardFooter>
      </div>
    </div>
  );
}
