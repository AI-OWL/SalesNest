'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, Paperclip, Plus, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { onbCardShell, onbInputCls, onbStepPrimaryBtn, onbWizardPrevBtn } from '@/app/onboarding/onboardingBlockTheme';
import {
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
  ScrollableUploadedDocumentsPanel,
} from '@/features/onboarding/teamDocumentUploadFilesPanel';
import type { TeamUploadMode } from '@/features/onboarding/TeamUploadModeSelector';
import { TeamUploadModeSelector } from '@/features/onboarding/TeamUploadModeSelector';
import {
  QUICK_ANSWER_MAX_WORDS,
  QUICK_ANSWER_PROMPTS,
  TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX,
  TEAM_DOCUMENT_UPLOAD_SECTIONS,
  hasQuickAnswerOverLimit,
  quickAnswerWordCount,
  type QuickAnswers,
  type TeamDocumentUploadSectionId,
} from '@/features/onboarding/teamDocumentUploadSections';
import {
  missingFieldsForUploadSection,
  notesPlaceholderForGapFields,
} from '@/features/onboarding/buildOnboardingDnaGapHints';
import { OnboardingMissingFieldsList } from '@/features/onboarding/OnboardingMissingFieldsList';
import { DNA_REVIEW_COMPLETENESS_THRESHOLD } from '@/features/onboarding/teamDnaReviewFields';
import type { RagGapReport, RagUnreadableFile } from '@/features/onboarding/rag/onboardingRagApi';
import { UnreadableFilesNotice } from '@/features/onboarding/rag/UnreadableFilesNotice';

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
  /** Short structured answers keyed by prompt id (topic mode only). */
  quickAnswers?: QuickAnswers;
  onQuickAnswersChange?: (next: QuickAnswers) => void;
  confirmed: boolean;
  onConfirmedChange: (value: boolean) => void;
  activeTabIndex: number;
  onActiveTabIndexChange: (index: number) => void;
  visitedTabIndices: Set<number>;
  onTabVisited: (index: number) => void;
  onContinue: () => void;
  resumeMode?: boolean;
  gapSectionIds?: Set<TeamDocumentUploadSectionId>;
  gapReport?: RagGapReport | null;
  dnaPct?: number;
  /** Single comprehensive doc vs per-topic tabs. */
  uploadMode?: TeamUploadMode;
  onUploadModeChange?: (mode: TeamUploadMode) => void;
  pipelineBusy?: boolean;
  /** Files from the last ingest that produced no content (shown by name, excluded from counts). */
  unreadableFiles?: RagUnreadableFile[];
};

const EMPTY_QUICK_ANSWERS: QuickAnswers = {};

function entryFilename(entry: SectionUploadEntry): string {
  return entry.file?.name ?? entry.priorUpload?.filename ?? '';
}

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

function combineAllSectionNotes(notes: SectionUploadNotes): string {
  const parts = TEAM_DOCUMENT_UPLOAD_SECTIONS.map((s) => (notes[s.id] ?? '').trim()).filter(Boolean);
  return parts.join('\n\n');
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
  quickAnswers = EMPTY_QUICK_ANSWERS,
  onQuickAnswersChange,
  confirmed,
  onConfirmedChange,
  activeTabIndex,
  onActiveTabIndexChange,
  visitedTabIndices,
  onTabVisited,
  onContinue,
  resumeMode = false,
  gapSectionIds,
  gapReport,
  dnaPct = 0,
  uploadMode = 'sections',
  onUploadModeChange,
  pipelineBusy = false,
  unreadableFiles = [],
}: Props) {
  const isSingleMode = uploadMode === 'single' && !resumeMode;
  const [docError, setDocError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [previewEntry, setPreviewEntry] = useState<SectionUploadEntry | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeSection = isSingleMode
    ? TEAM_DOCUMENT_UPLOAD_SECTIONS[0]
    : TEAM_DOCUMENT_UPLOAD_SECTIONS[activeTabIndex];
  const ActiveIcon = activeSection.icon;
  const isLastTab = isSingleMode || activeTabIndex === TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX;
  const activeFiles = isSingleMode
    ? TEAM_DOCUMENT_UPLOAD_SECTIONS.flatMap((s) => sectionFiles[s.id] ?? [])
    : sectionFiles[activeSection.id];
  const activeNotes = isSingleMode
    ? combineAllSectionNotes(sectionNotes)
    : (sectionNotes[activeSection.id] ?? '');
  const visitedLastTab = visitedTabIndices.has(TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX);
  const totalFiles = TEAM_DOCUMENT_UPLOAD_SECTIONS.reduce(
    (sum, s) => sum + (sectionFiles[s.id]?.length ?? 0),
    0,
  );
  const unreadableNames = useMemo(
    () => new Set(unreadableFiles.map((f) => f.filename)),
    [unreadableFiles],
  );
  const unreadableAttachedCount = TEAM_DOCUMENT_UPLOAD_SECTIONS.reduce(
    (sum, s) =>
      sum + (sectionFiles[s.id] ?? []).filter((e) => unreadableNames.has(entryFilename(e))).length,
    0,
  );
  const fileCountLabel = `${totalFiles} file${totalFiles === 1 ? '' : 's'}${
    unreadableAttachedCount > 0 ? ` · ${unreadableAttachedCount} not read` : ''
  }`;

  const addFiles = useCallback(
    (files: FileList | null) => {
      setDocError(null);
      if (!files?.length) return;
      const targetSectionId = isSingleMode ? ('company' as TeamDocumentUploadSectionId) : activeSection.id;
      const additions: SectionUploadEntry[] = [];
      for (const file of Array.from(files)) {
        if (!isAcceptedOnboardingDoc(file.name)) {
          setDocError('Use PDF, Word, PowerPoint, Excel, HTML, or an image');
          continue;
        }
        additions.push({
          id: `${targetSectionId}-${file.name}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          file,
        });
      }
      if (!additions.length) return;
      onSectionFilesChange({
        ...sectionFiles,
        [targetSectionId]: [...sectionFiles[targetSectionId], ...additions],
      });
    },
    [activeSection.id, isSingleMode, onSectionFilesChange, sectionFiles],
  );

  const removeFile = useCallback(
    (fileId: string) => {
      setPreviewEntry((cur) => (cur?.id === fileId ? null : cur));
      if (isSingleMode) {
        const next = { ...sectionFiles };
        for (const section of TEAM_DOCUMENT_UPLOAD_SECTIONS) {
          next[section.id] = sectionFiles[section.id].filter((f) => f.id !== fileId);
        }
        onSectionFilesChange(next);
        return;
      }
      onSectionFilesChange({
        ...sectionFiles,
        [activeSection.id]: sectionFiles[activeSection.id].filter((f) => f.id !== fileId),
      });
    },
    [activeSection.id, isSingleMode, onSectionFilesChange, sectionFiles],
  );

  useEffect(() => {
    setPreviewEntry(null);
  }, [activeSection.id]);

  const updateSectionNotes = useCallback(
    (value: string) => {
      if (isSingleMode) {
        onSectionNotesChange({
          ...sectionNotes,
          company: value,
        });
        return;
      }
      onSectionNotesChange({
        ...sectionNotes,
        [activeSection.id]: value,
      });
    },
    [activeSection.id, isSingleMode, onSectionNotesChange, sectionNotes],
  );

  const goToTab = (index: number) => {
    onActiveTabIndexChange(index);
    onTabVisited(index);
  };

  const goNext = () => {
    if (!isSingleMode && activeTabIndex < TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX) {
      goToTab(activeTabIndex + 1);
      return;
    }
    if (canContinueFromLastTab && !pipelineBusy) onContinue();
  };

  const goPrev = () => {
    if (activeTabIndex > 0) goToTab(activeTabIndex - 1);
  };

  const sectionUploadCount = (sectionId: TeamDocumentUploadSectionId) =>
    (sectionFiles[sectionId] ?? []).filter((e) => !unreadableNames.has(entryFilename(e))).length;

  const sectionIsCompleteInResume = (sectionId: TeamDocumentUploadSectionId) =>
    Boolean(resumeMode && gapSectionIds && !gapSectionIds.has(sectionId));

  const quickAnswersOverLimit = !isSingleMode && hasQuickAnswerOverLimit(quickAnswers);
  const canContinueFromLastTab =
    !quickAnswersOverLimit &&
    (resumeMode ? true : isSingleMode ? confirmed && totalFiles > 0 : visitedLastTab && confirmed);
  const activeQuickPrompts = isSingleMode || !onQuickAnswersChange ? [] : QUICK_ANSWER_PROMPTS[activeSection.id];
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

  const hasGapFocus = Boolean(gapSectionIds && gapSectionIds.size > 0);
  const activeMissingFields = missingFieldsForUploadSection(gapReport, activeSection.id, dnaPct);
  const pointsToGo = Math.max(0, DNA_REVIEW_COMPLETENESS_THRESHOLD - dnaPct);
  const notesPlaceholder =
    activeMissingFields.length > 0
      ? notesPlaceholderForGapFields(activeMissingFields)
      : sectionNotesPlaceholder(activeSection.id);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 sm:gap-5">
      <DocumentPreviewModal entry={previewEntry} onClose={() => setPreviewEntry(null)} />

      <OnboardingPageHeader
        compact
        title={hasGapFocus ? 'Add what\'s missing' : resumeMode ? 'Add missing information' : 'Share your company knowledge'}
        description={
          hasGapFocus
            ? `You're at ${dnaPct}%. Add the specific details below to reach ${DNA_REVIEW_COMPLETENESS_THRESHOLD}%.`
            : resumeMode
              ? 'Upload additional documents or notes for the topics marked below.'
              : isSingleMode
                ? 'Upload your company document. We extract details into your Company Information template.'
                : 'Upload documents per topic and add optional notes where helpful.'
        }
      />

      {hasGapFocus ? (
        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-4 py-4 sm:px-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
                Company Information
              </p>
              <p className="mt-1 text-sn-base font-medium text-[color:var(--t1)]">
                {pointsToGo}% more needed to unlock review
              </p>
            </div>
            <p className="text-2xl font-semibold tabular-nums text-[color:var(--t1)]">{dnaPct}%</p>
          </div>
          <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-[color:var(--s3)]">
            <div
              className="h-full rounded-full bg-[color:var(--onb-blue)] transition-all"
              style={{ width: `${dnaPct}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-amber-500/80"
              style={{ left: `${DNA_REVIEW_COMPLETENESS_THRESHOLD}%` }}
              aria-hidden
            />
          </div>
        </div>
      ) : null}

      <div className={cn(onbCardShell, 'flex flex-col overflow-hidden rounded-2xl')}>
        {!resumeMode && onUploadModeChange ? (
          <div className="shrink-0 border-b border-[color:var(--line)] px-4 py-4 sm:px-6 sm:py-5">
            <p className="mb-3 text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
              How would you like to upload?
            </p>
            <TeamUploadModeSelector mode={uploadMode} onModeChange={onUploadModeChange} />
          </div>
        ) : null}

        {!isSingleMode ? (
          <div className="shrink-0 border-b border-[color:var(--line)] px-5 pt-4 sm:px-8 sm:pt-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
                Topics
              </p>
              <p className="text-sn-xs tabular-nums text-[color:var(--t2)]">{fileCountLabel}</p>
            </div>
            <nav
              className="-mx-1 flex gap-0.5 overflow-x-auto pb-0"
              role="tablist"
              aria-label="Document sections"
            >
              {TEAM_DOCUMENT_UPLOAD_SECTIONS.map((section, index) => {
                const count = sectionUploadCount(section.id);
                const isActive = index === activeTabIndex;
                const needsAttention = Boolean(gapSectionIds?.has(section.id));
                const sectionMissingCount = needsAttention
                  ? missingFieldsForUploadSection(gapReport, section.id, dnaPct).length
                  : 0;
                const completeInResume = sectionIsCompleteInResume(section.id);
                return (
                  <button
                    key={section.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => goToTab(index)}
                    className={cn(
                      'relative shrink-0 rounded-t-lg px-3.5 pb-3 pt-2 text-sn-sm font-medium transition-colors',
                      isActive
                        ? 'text-[color:var(--t1)]'
                        : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                    )}
                  >
                    {section.shortLabel}
                    {needsAttention ? (
                      <span
                        className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500/90 px-1 text-sn-xs font-semibold tabular-nums text-white"
                        aria-label={`${sectionMissingCount || 1} item${sectionMissingCount === 1 ? '' : 's'} needed`}
                      >
                        {sectionMissingCount || 1}
                      </span>
                    ) : completeInResume ? (
                      <CheckCircle2 className="ml-1 inline h-3.5 w-3.5 text-emerald-600" aria-label="Complete" />
                    ) : null}
                    {!needsAttention && !completeInResume && count > 0 ? (
                      <span className="ml-1 text-sn-xs text-[color:var(--onb-blue)]">({count})</span>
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
        ) : (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line)] px-5 py-4 sm:px-8">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
              Your document
            </p>
            <p className="text-sn-xs tabular-nums text-[color:var(--t2)]">{fileCountLabel}</p>
          </div>
        )}

        <div role="tabpanel">
          <div className="flex flex-col gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-6">
            <UnreadableFilesNotice files={unreadableFiles} />
            {(resumeMode || hasGapFocus) && activeMissingFields.length > 0 ? (
              <div className="space-y-2.5">
                <p className="text-sn-sm font-medium text-[color:var(--t1)]">
                  Still missing for {activeSection.shortLabel}:
                </p>
                <OnboardingMissingFieldsList fields={activeMissingFields} compact />
              </div>
            ) : null}

            {!isSingleMode ? (
              <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-4 py-4 sm:px-5 sm:py-5">
                <div className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--onb-blue)]">
                    <ActiveIcon className="h-[18px] w-[18px]" aria-hidden />
                  </span>
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-sn-base font-medium text-[color:var(--t1)]">{activeSection.title}</p>
                    <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">{activeSection.description}</p>
                    <p className="text-sn-xs text-[color:var(--t3)]">{activeSection.documentHints.join(' · ')}</p>
                  </div>
                </div>
              </div>
            ) : null}

            <div
              className={cn(
                'grid grid-cols-1 gap-5 sm:gap-6',
                !isSingleMode && 'lg:grid-cols-2 lg:items-start',
              )}
            >
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
                    Upload documents
                  </p>
                  {hasFiles ? (
                    <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">
                      {activeFiles.length} file{activeFiles.length === 1 ? '' : 's'}
                    </span>
                  ) : null}
                </div>

                <div
                  role="presentation"
                  {...dropZoneHandlers}
                className={cn(
                  'flex flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed px-5 py-6 transition-colors',
                  hasFiles ? 'min-h-[6.5rem]' : 'min-h-[8.5rem] sm:min-h-[9rem]',
                    dragOver
                      ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue-soft)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s2)]/30',
                  )}
                >
                  {hasFiles ? (
                    <>
                      <Plus className="h-5 w-5 text-[color:var(--onb-blue)]" aria-hidden />
                      <p className="text-sn-base font-medium text-[color:var(--t1)]">Add more files</p>
                      <p className="text-center text-sn-xs text-[color:var(--t2)]">Drop here or browse</p>
                    </>
                  ) : (
                    <>
                      <Upload className="h-6 w-6 text-[color:var(--t2)]" aria-hidden />
                      <p className="text-sn-base font-medium text-[color:var(--t1)]">Drop files here</p>
                      <p className="max-w-xs text-center text-sn-sm leading-relaxed text-[color:var(--t2)]">
                        PDF, Word, PowerPoint, Excel, HTML, or images
                      </p>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 inline-flex items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-2 text-sn-sm font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
                  >
                    <Paperclip className="h-4 w-4 text-[color:var(--onb-blue)]" aria-hidden />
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
                  <p role="alert" className="text-sn-sm text-[color:var(--r)]">
                    {docError}
                  </p>
                ) : null}

                {hasFiles ? (
                  <ScrollableUploadedDocumentsPanel
                    files={activeFiles}
                    onRemove={removeFile}
                    onPreview={setPreviewEntry}
                    unreadableNames={unreadableNames}
                  />
                ) : null}
              </div>

              <div className="flex flex-col gap-4">
                {activeQuickPrompts.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
                      Quick answers <span className="font-normal normal-case tracking-normal">(optional, a sentence or two each)</span>
                    </p>
                    {activeQuickPrompts.map((prompt) => {
                      const value = quickAnswers[prompt.promptId] ?? '';
                      const words = quickAnswerWordCount(value);
                      const over = words > QUICK_ANSWER_MAX_WORDS;
                      const fieldId = `onb-quick-answer-${prompt.promptId}`;
                      return (
                        <div key={prompt.promptId} className="flex flex-col gap-1.5">
                          <label htmlFor={fieldId} className="text-sn-sm text-[color:var(--t1)]">
                            {prompt.question}
                          </label>
                          <textarea
                            id={fieldId}
                            value={value}
                            rows={2}
                            aria-invalid={over || undefined}
                            aria-describedby={`${fieldId}-count`}
                            onChange={(e) =>
                              onQuickAnswersChange?.({ ...quickAnswers, [prompt.promptId]: e.target.value })
                            }
                            className={cn(onbInputCls(over), 'min-h-[3.5rem] resize-y py-2 text-sn-sm leading-relaxed')}
                          />
                          {words > 0 ? (
                            <p
                              id={`${fieldId}-count`}
                              className={cn(
                                'text-right text-sn-xs tabular-nums',
                                over ? 'text-[color:var(--r)]' : 'text-[color:var(--t3)]',
                              )}
                            >
                              {over
                                ? `${words} / ${QUICK_ANSWER_MAX_WORDS} words. Shorten this, or put the detail in a document.`
                                : `${words} / ${QUICK_ANSWER_MAX_WORDS} words`}
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
                <label
                  htmlFor={notesFieldId}
                  className="text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]"
                >
                  {activeMissingFields.length > 0 ? 'Answer in your own words' : activeQuickPrompts.length > 0 ? (
                    <>Anything else <span className="font-normal normal-case tracking-normal">(optional)</span></>
                  ) : (
                    <>Additional information <span className="font-normal normal-case tracking-normal">(optional)</span></>
                  )}
                </label>
                <textarea
                  id={notesFieldId}
                  value={activeNotes}
                  onChange={(e) => updateSectionNotes(e.target.value)}
                  placeholder={notesPlaceholder}
                  rows={isSingleMode ? 3 : activeQuickPrompts.length > 0 ? 2 : 4}
                  className={cn(onbInputCls(false), 'min-h-[5.5rem] resize-y py-2.5 text-sn-base leading-relaxed sm:min-h-[6rem]')}
                />
              </div>
            </div>

            {(isLastTab || isSingleMode) && !resumeMode ? (
              <div className="border-t border-[color:var(--line)] pt-5">
                <OnboardingConfirmRow
                  id="onb-upload-confirm"
                  checked={confirmed}
                  disabled={isSingleMode ? false : !visitedLastTab}
                  onCheckedChange={onConfirmedChange}
                  title="I confirm I've shared what I can"
                  description={
                    isSingleMode
                      ? 'We will analyze your document and populate your Company Information template.'
                      : visitedLastTab
                        ? 'You can add more documents later from Company Information settings.'
                        : 'Review each topic above, then confirm to continue.'
                  }
                />
              </div>
            ) : null}
          </div>
        </div>

        <div className="sticky bottom-0 z-[1] shrink-0 bg-[color:var(--s1)]/95 backdrop-blur-sm">
          <OnboardingCardFooter>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <p
              className={cn(
                'text-sn-xs leading-relaxed',
                quickAnswersOverLimit ? 'text-[color:var(--r)]' : 'text-[color:var(--t2)]',
              )}
              role={quickAnswersOverLimit ? 'alert' : undefined}
            >
              {quickAnswersOverLimit
                ? `Keep each quick answer to ${QUICK_ANSWER_MAX_WORDS} words to continue.`
                : isSingleMode
                  ? 'Single document · all sections extracted automatically'
                  : `Topic ${activeTabIndex + 1} of ${TEAM_DOCUMENT_UPLOAD_SECTIONS.length} · optional per section`}
            </p>
            <div className="flex flex-wrap items-center gap-3">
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
                    disabled={quickAnswersOverLimit}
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
                  disabled={!canContinueFromLastTab || pipelineBusy}
                  className={cn(onbStepPrimaryBtn, 'rounded-xl')}
                  onClick={goNext}
                >
                  {pipelineBusy ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
                      Processing…
                    </>
                  ) : (
                    <>
                      Continue
                      <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                    </>
                  )}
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
    </div>
  );
}
