'use client';

import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Circle, Loader2, Paperclip, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { onbQuizInputCls, onbStepPrimaryBtn } from '@/app/onboarding/onboardingBlockTheme';
import type { OnboardingDnaGapField } from '@/features/onboarding/buildOnboardingDnaGapHints';
import {
  TEAM_ONBOARDING_DOC_ACCEPT,
  isAcceptedOnboardingDoc,
} from '@/features/onboarding/teamOnboardingDocAttach';
import { GapFillProgressPanel } from '@/features/onboarding/GapFillProgressPanel';
import type { GapFillPhase } from '@/features/onboarding/submitOnboardingGapFill';

type Props = {
  fields: OnboardingDnaGapField[];
  compact?: boolean;
  optional?: boolean;
  className?: string;
  busyFieldId?: string | null;
  gapFillPhase?: GapFillPhase | null;
  gapFillHasFiles?: boolean;
  onSubmit: (field: OnboardingDnaGapField, payload: { text: string; files: File[] }) => Promise<void>;
};

type DraftState = {
  text: string;
  files: File[];
};

export function OnboardingInteractiveGapList({
  fields,
  compact = false,
  optional = false,
  className,
  busyFieldId = null,
  gapFillPhase = null,
  gapFillHasFiles = false,
  onSubmit,
}: Props) {
  const [openFieldId, setOpenFieldId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [docError, setDocError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeFileFieldRef = useRef<string | null>(null);

  if (!fields.length) return null;

  const getDraft = (fieldId: string): DraftState =>
    drafts[fieldId] ?? { text: '', files: [] };

  const updateDraft = (fieldId: string, patch: Partial<DraftState>) => {
    setDrafts((prev) => ({
      ...prev,
      [fieldId]: { ...getDraft(fieldId), ...patch },
    }));
  };

  const toggleField = (fieldId: string) => {
    setDocError(null);
    setOpenFieldId((cur) => (cur === fieldId ? null : fieldId));
  };

  const addFiles = (fieldId: string, fileList: FileList | null) => {
    setDocError(null);
    if (!fileList?.length) return;
    const additions: File[] = [];
    for (const file of Array.from(fileList)) {
      if (!isAcceptedOnboardingDoc(file.name)) {
        setDocError('Use PDF, Word, PowerPoint, Excel, HTML, or an image');
        continue;
      }
      additions.push(file);
    }
    if (!additions.length) return;
    setDrafts((prev) => {
      const draft = prev[fieldId] ?? { text: '', files: [] };
      return {
        ...prev,
        [fieldId]: { ...draft, files: [...draft.files, ...additions] },
      };
    });
  };

  const removeFile = (fieldId: string, index: number) => {
    const draft = getDraft(fieldId);
    updateDraft(fieldId, {
      files: draft.files.filter((_, i) => i !== index),
    });
  };

  const openFilePicker = (fieldId: string) => {
    activeFileFieldRef.current = fieldId;
    fileInputRef.current?.click();
  };

  const handleSave = async (field: OnboardingDnaGapField) => {
    const draft = getDraft(field.fieldId);
    if (!draft.text.trim() && !draft.files.length) {
      setDocError('Add an answer or attach a file');
      return;
    }
    setDocError(null);
    try {
      await onSubmit(field, { text: draft.text, files: draft.files });
    } catch (e) {
      setDocError(e instanceof Error ? e.message : 'Could not save. Please try again.');
      return;
    }
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[field.fieldId];
      return next;
    });
    setOpenFieldId(null);
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={TEAM_ONBOARDING_DOC_ACCEPT}
        className="sr-only"
        onChange={(e) => {
          const fieldId = activeFileFieldRef.current;
          if (fieldId) addFiles(fieldId, e.target.files);
          e.target.value = '';
        }}
      />

      <ul className={cn('space-y-1.5', className)}>
        {fields.map((field) => {
          const isOpen = openFieldId === field.fieldId;
          const isBusy = busyFieldId === field.fieldId;
          const draft = getDraft(field.fieldId);

          return (
            <li
              key={`${field.sectionId}-${field.fieldId}`}
              className={cn(
                'overflow-hidden rounded-xl transition-colors',
                isOpen
                  ? 'bg-[color:var(--s2)]'
                  : 'bg-[color:color-mix(in_oklab,var(--s2)_55%,transparent)]',
              )}
            >
              <button
                type="button"
                onClick={() => toggleField(field.fieldId)}
                disabled={isBusy}
                className={cn(
                  'flex w-full items-center gap-3 text-left transition-colors',
                  compact ? 'px-3.5 py-3' : 'px-4 py-3.5',
                  !isOpen && 'hover:bg-[color:color-mix(in_oklab,var(--s2)_80%,var(--s3)_20%)]',
                  isBusy && 'cursor-wait opacity-80',
                )}
                aria-expanded={isOpen}
              >
                <Circle
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    optional ? 'text-[color:var(--t3)]' : 'text-[color:var(--onb-blue)]',
                  )}
                  aria-hidden
                />
                <span
                  className={cn(
                    'min-w-0 flex-1 font-medium text-[color:var(--t1)]',
                    compact ? 'text-[13px]' : 'text-[14px]',
                  )}
                >
                  {field.fieldLabel}
                </span>
                <span className="shrink-0 text-[color:var(--t3)]" aria-hidden>
                  {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </span>
              </button>

              {isOpen ? (
                <div className="px-4 pb-4 pt-0 sm:px-5 sm:pb-5">
                  {isBusy && gapFillPhase ? (
                    <GapFillProgressPanel
                      phase={gapFillPhase}
                      fieldLabel={field.fieldLabel}
                      hasFiles={gapFillHasFiles}
                    />
                  ) : (
                  <div className="space-y-4">
                    <textarea
                      id={`gap-text-${field.fieldId}`}
                      value={draft.text}
                      onChange={(e) => updateDraft(field.fieldId, { text: e.target.value })}
                      placeholder={field.placeholder}
                      rows={4}
                      className={cn(
                        onbQuizInputCls(false),
                        'min-h-[100px] resize-y text-[14px] leading-relaxed',
                      )}
                    />

                    <div className="flex items-center gap-3">
                      <div className="h-px flex-1 bg-[color:var(--line)]" aria-hidden />
                      <span className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
                        or
                      </span>
                      <div className="h-px flex-1 bg-[color:var(--line)]" aria-hidden />
                    </div>

                    <button
                      type="button"
                      onClick={() => openFilePicker(field.fieldId)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--s3)] px-4 py-3 text-[13px] font-medium text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
                    >
                      <Paperclip className="h-4 w-4 shrink-0" aria-hidden />
                      Attach a document
                    </button>

                    {draft.files.length > 0 ? (
                      <ul className="space-y-1.5">
                        {draft.files.map((file, idx) => (
                          <li
                            key={`${file.name}-${idx}`}
                            className="flex items-center gap-2 rounded-lg bg-[color:var(--s3)] px-3 py-2 ring-1 ring-inset ring-[color:var(--line)]"
                          >
                            <Paperclip className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                            <span className="min-w-0 flex-1 truncate text-[13px] text-[color:var(--t1)]">
                              {file.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeFile(field.fieldId, idx)}
                              className="shrink-0 rounded p-0.5 text-[color:var(--t3)] hover:text-[color:var(--t1)]"
                              aria-label={`Remove ${file.name}`}
                            >
                              <X className="h-3.5 w-3.5" aria-hidden />
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {docError && openFieldId === field.fieldId ? (
                      <p className="text-[12px] text-[hsl(var(--destructive))]" role="alert">
                        {docError}
                      </p>
                    ) : null}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-9 rounded-lg text-[color:var(--t2)]"
                        onClick={() => toggleField(field.fieldId)}
                        disabled={isBusy}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleSave(field)}
                        className={cn(onbStepPrimaryBtn, 'h-9 rounded-lg px-4')}
                      >
                        {isBusy ? (
                          <>
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />
                            Saving
                          </>
                        ) : (
                          'Save'
                        )}
                      </Button>
                    </div>
                  </div>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
