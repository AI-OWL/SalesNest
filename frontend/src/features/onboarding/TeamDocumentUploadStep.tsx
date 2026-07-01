'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Paperclip, Plus, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { onbCardShell, onbInputCls, onbStepPrimaryBtn, onbWizardPrevBtn } from '@/app/onboarding/onboardingBlockTheme';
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
  DocumentPreviewModal,
  UploadedDocumentsPanel,
} from '@/features/onboarding/teamDocumentUploadFilesPanel';
import {
  TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX,
  TEAM_DOCUMENT_UPLOAD_SECTIONS,
  type TeamDocumentUploadSectionId,
} from '@/features/onboarding/teamDocumentUploadSections';

export type SectionUploadEntry = {
  id: string;
  file?: File;
  /** Server-side document from a prior ingest (resume mode). */
  priorUpload?: {
    documentId: string;
    filename: string;
    sizeBytes: number;
  };
};

export type SectionUploadFiles = Record<TeamDocumentUploadSectionId, SectionUploadEntry[]>;

export type SectionUploadNotes = Record<TeamDocumentUploadSectionId, string>;

type Props = {
  sectionFiles: SectionUploadFiles;
  onSectionFilesChange: (next: SectionUploadFiles) => void;
  sectionNotes: SectionUploadNotes;
  onSectionNotesChange: (next: SectionUploadNotes) => void;
  confirmed: boolean;
  onConfirmedChange: (value: boolean) => void;
  activeTabIndex: number;
  onActiveTabIndexChange: (index: number) => void;
  visitedTabIndices: Set<number>;
  onTabVisited: (index: number) => void;
  onContinue: () => void;
  resumeMode?: boolean;
  gapSectionIds?: Set<TeamDocumentUploadSectionId>;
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

function emptySectionNotes(): SectionUploadNotes {
  return TEAM_DOCUMENT_UPLOAD_SECTIONS.reduce(
    (acc, section) => {
      acc[section.id] = '';
      return acc;
    },
    {} as SectionUploadNotes,
  );
}

export function createEmptySectionUploadFiles(): SectionUploadFiles {
  return emptySectionFiles();
}

export function createEmptySectionUploadNotes(): SectionUploadNotes {
  return emptySectionNotes();
}

function sectionNotesPlaceholder(sectionId: TeamDocumentUploadSectionId): string {
  const section = TEAM_DOCUMENT_UPLOAD_SECTIONS.find((s) => s.id === sectionId);
  const example = section?.examples[0];
  if (sectionId === 'anything-else') {
    return 'Anything else we should know — positioning, regions, partner deals…';
  }
  if (example) {
    return `e.g. ${example} — or other context not in your files`;
  }
  return 'Add context or details not covered in your files (optional)';
}

export function TeamDocumentUploadStep({
  sectionFiles,
  onSectionFilesChange,
  sectionNotes,
  onSectionNotesChange,
  confirmed,
  onConfirmedChange,
  activeTabIndex,
  onActiveTabIndexChange,
  visitedTabIndices,
  onTabVisited,
  onContinue,
  resumeMode = false,
  gapSectionIds,
}: Props) {
  const [docError, setDocError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [previewEntry, setPreviewEntry] = useState<SectionUploadEntry | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeSection = TEAM_DOCUMENT_UPLOAD_SECTIONS[activeTabIndex];
  const ActiveIcon = activeSection.icon;
  const isLastTab = activeTabIndex === TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX;
  const activeFiles = sectionFiles[activeSection.id];
  const activeNotes = sectionNotes[activeSection.id] ?? '';
  const visitedLastTab = visitedTabIndices.has(TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX);
  const totalFiles = TEAM_DOCUMENT_UPLOAD_SECTIONS.reduce(
    (sum, s) => sum + (sectionFiles[s.id]?.length ?? 0),
    0,
  );

  const addFiles = useCallback(
    (files: FileList | null) => {
      setDocError(null);
      if (!files?.length) return;
      const additions: SectionUploadEntry[] = [];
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
      setPreviewEntry((cur) => (cur?.id === fileId ? null : cur));
      onSectionFilesChange({
        ...sectionFiles,
        [activeSection.id]: sectionFiles[activeSection.id].filter((f) => f.id !== fileId),
      });
    },
    [activeSection.id, onSectionFilesChange, sectionFiles],
  );

  useEffect(() => {
    setPreviewEntry(null);
  }, [activeSection.id]);

  const updateSectionNotes = useCallback(
    (value: string) => {
      onSectionNotesChange({
        ...sectionNotes,
        [activeSection.id]: value,
      });
    },
    [activeSection.id, onSectionNotesChange, sectionNotes],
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

  const sectionIsCompleteInResume = (sectionId: TeamDocumentUploadSectionId) =>
    Boolean(resumeMode && gapSectionIds && !gapSectionIds.has(sectionId));

  const canContinueFromLastTab = resumeMode ? true : visitedLastTab && confirmed;
  const notesFieldId = `onb-section-notes-${activeSection.id}`;
  const hasFiles = activeFiles.length > 0;

  const dropZoneHandlers = {
    onDragEnter: (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(true);
    },
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(true);
    },
    onDragLeave: () => setDragOver(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      addFiles(e.dataTransfer.files);
    },
  };

  return (
    <div className={cn('mx-auto flex h-full min-h-0 w-full flex-col gap-4', ONBOARDING_CONTENT_MAX_W)}>
      <DocumentPreviewModal entry={previewEntry} onClose={() => setPreviewEntry(null)} />
      <OnboardingPageHeader
        title={resumeMode ? 'Add missing information' : 'Share your company knowledge'}
        description={
          resumeMode
            ? 'Upload additional documents or add notes for the topics marked below. We will reprocess them to finish your workspace setup.'
            : 'For each topic, upload documents and add optional notes with extra context.'
        }
      />

      <div className={cn(onbCardShell, 'flex min-h-0 flex-1 flex-col overflow-hidden')}>
        <div className="shrink-0 border-b border-[color:var(--line)] px-6 pt-4 sm:px-9">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[color:var(--t2)]">
              Topics
            </p>
            <p className="text-[12px] text-[color:var(--t2)]">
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
              const needsAttention = Boolean(gapSectionIds?.has(section.id));
              const completeInResume = sectionIsCompleteInResume(section.id);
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
                      : completeInResume
                        ? 'text-[color:var(--t2)]/80'
                        : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {section.shortLabel}
                  {needsAttention ? (
                    <span className="ml-1 text-[10px] font-semibold uppercase tracking-wide text-amber-600">
                      Needs info
                    </span>
                  ) : completeInResume ? (
                    <CheckCircle2
                      className="ml-1 inline h-3.5 w-3.5 text-emerald-600"
                      aria-label="Complete"
                    />
                  ) : null}
                  {!needsAttention && !completeInResume && count > 0 ? (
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
          className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-6 py-5 sm:px-9 sm:py-6"
          role="tabpanel"
        >
          {resumeMode && gapSectionIds?.has(activeSection.id) ? (
            <div className="shrink-0 rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-[13px] leading-relaxed text-[color:var(--t2)]">
              <span className="font-medium text-amber-700 dark:text-amber-500">Needs attention.</span>{' '}
              We could not extract enough information for this topic. Add files or notes below.
            </div>
          ) : null}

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
                <p className="text-[12px] text-[color:var(--t2)]">
                  {activeSection.documentHints.join(' · ')}
                </p>
              </div>
            </div>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="flex min-h-0 flex-col gap-3">
              <div className="flex shrink-0 items-center justify-between gap-2">
                <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-[color:var(--t2)]">
                  Upload documents
                </p>
                {hasFiles ? (
                  <span className="text-[11px] text-[color:var(--t2)]">
                    {activeFiles.length} file{activeFiles.length === 1 ? '' : 's'}
                  </span>
                ) : null}
              </div>

              <div
                role="presentation"
                {...dropZoneHandlers}
                className={cn(
                  'flex shrink-0 flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 transition-colors',
                  hasFiles ? 'py-3' : 'min-h-[10rem] flex-1 py-5 sm:min-h-0',
                  dragOver
                    ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue-soft)]'
                    : 'border-[color:var(--line2)] bg-[color:var(--s2)]/40',
                )}
              >
                {hasFiles ? (
                  <>
                    <Plus className="h-4 w-4 shrink-0 text-[color:var(--onb-blue)]" aria-hidden />
                    <p className="text-[13px] font-medium text-[color:var(--t1)]">Add more files</p>
                    <p className="text-center text-[11px] text-[color:var(--t2)]">
                      Drop here or browse — multiple files supported
                    </p>
                  </>
                ) : (
                  <>
                    <Upload className="h-5 w-5 shrink-0 text-[color:var(--t2)]" aria-hidden />
                    <p className="text-[14px] font-medium text-[color:var(--t1)]">Drop files here</p>
                    <p className="text-center text-[12px] text-[color:var(--t2)]">
                      PDF, Word, PowerPoint, Excel, HTML, or images · multiple files OK
                    </p>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-0.5 inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-1.5 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
                >
                  <Paperclip className="h-3.5 w-3.5 text-[color:var(--onb-blue)]" aria-hidden />
                  {hasFiles ? 'Browse files' : 'Choose files'}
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

              {hasFiles ? (
                <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
                  <UploadedDocumentsPanel
                    files={activeFiles}
                    onRemove={removeFile}
                    onPreview={setPreviewEntry}
                  />
                </div>
              ) : null}
            </div>

            <div className="flex min-h-0 flex-col gap-3">
              <label
                htmlFor={notesFieldId}
                className="shrink-0 text-[12px] font-medium uppercase tracking-[0.08em] text-[color:var(--t2)]"
              >
                Additional information
              </label>
              <textarea
                id={notesFieldId}
                value={activeNotes}
                onChange={(e) => updateSectionNotes(e.target.value)}
                placeholder={sectionNotesPlaceholder(activeSection.id)}
                className={cn(onbInputCls(false), 'min-h-[10rem] flex-1 resize-none py-2.5 sm:min-h-0')}
              />
            </div>
          </div>

          {isLastTab && !resumeMode ? (
            <OnboardingConfirmRow
              id="onb-upload-confirm"
              checked={confirmed}
              disabled={!visitedLastTab}
              onCheckedChange={onConfirmedChange}
              plain
              title="I confirm I've shared what I can"
              description={
                visitedLastTab
                  ? 'You can add more documents later from Company DNA settings.'
                  : 'Review each topic above, then confirm to continue.'
              }
            />
          ) : null}
        </div>

        <OnboardingCardFooter>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[12px] text-[color:var(--t2)]">
              Topic {activeTabIndex + 1} of {TEAM_DOCUMENT_UPLOAD_SECTIONS.length} · optional per section
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              {!resumeMode || activeTabIndex > 0 ? (
                <button
                  type="button"
                  onClick={goPrev}
                  disabled={activeTabIndex === 0}
                  className={onbWizardPrevBtn}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden />
                  Back
                </button>
              ) : null}
              {resumeMode ? (
                <>
                  {activeTabIndex < TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX ? (
                    <Button
                      type="button"
                      size="lg"
                      className={cn(onbStepPrimaryBtn, 'rounded-xl')}
                      onClick={goNext}
                    >
                      Next
                      <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="lg"
                    className={cn(onbStepPrimaryBtn, 'rounded-xl')}
                    onClick={onContinue}
                  >
                    Save and continue
                    <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                  </Button>
                </>
              ) : isLastTab ? (
                <Button
                  type="button"
                  size="lg"
                  disabled={!canContinueFromLastTab}
                  className={cn(onbStepPrimaryBtn, 'rounded-xl')}
                  onClick={goNext}
                >
                  Continue
                  <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="lg"
                  className={cn(onbStepPrimaryBtn, 'rounded-xl')}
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
