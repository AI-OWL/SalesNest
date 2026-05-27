'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbQuizInputCls } from '@/app/onboarding/onboardingBlockTheme';
import {
  TeamOnboardingAttachInlineTextarea,
  TeamOnboardingDocChips,
  TeamOnboardingHiddenDocInput,
  teamOnboardingTextareaAttachPad,
} from '@/features/onboarding/teamOnboardingDocAttach';
import { TeamBlockReviewRow } from '@/features/onboarding/teamBlockReview';

const WIZARD_STEPS = [
  {
    microLabel: 'ICP',
    title: 'Describe your Ideal Customer Profile',
    hint: 'Industry, company size, geography — what a great-fit account looks like.',
  },
  {
    microLabel: 'Primary buyer',
    title: 'Who is the primary buyer persona?',
    hint: 'Role + seniority (e.g. VP Sales, 200-person SaaS). What they care about on the first call.',
  },
  {
    microLabel: 'Other personas',
    title: 'Who else is in the deal?',
    hint: 'Champion, economic buyer, legal / procurement — short bullets or one per line.',
  },
  {
    microLabel: 'Pain points',
    title: 'What pains drive them to you?',
    hint: 'Problems before they buy — drives discovery and pitch drills.',
  },
  {
    microLabel: 'Objections',
    title: 'What objections do you hear most?',
    hint: '3–5 real lines (price, status quo, security). G2 is a good source if unsure.',
  },
  {
    microLabel: 'Triggers',
    title: 'What trigger events make them buy now?',
    hint: 'Funding, growth spikes, leadership changes, compliance deadlines…',
  },
] as const;

const QUESTION_COUNT = WIZARD_STEPS.length;
const REVIEW_INDEX = QUESTION_COUNT;
const NAV_DOT_COUNT = QUESTION_COUNT + 1;

function isStepValid(
  idx: number,
  p: {
    icpSummary: string;
    primaryBuyer: string;
    secondaryPersonas: string;
    painPoints: string;
    objections: string;
    triggerEvents: string;
  },
): boolean {
  switch (idx) {
    case 0:
      return p.icpSummary.trim().length >= 20;
    case 1:
      return p.primaryBuyer.trim().length >= 15;
    case 2:
      return p.secondaryPersonas.trim().length >= 10;
    case 3:
      return p.painPoints.trim().length >= 20;
    case 4:
      return p.objections.trim().length >= 15;
    case 5:
      return p.triggerEvents.trim().length >= 10;
    default:
      return false;
  }
}

export interface TeamIcpStepProps {
  icpSummary: string;
  onIcpSummaryChange: (v: string) => void;
  primaryBuyer: string;
  onPrimaryBuyerChange: (v: string) => void;
  secondaryPersonas: string;
  onSecondaryPersonasChange: (v: string) => void;
  painPoints: string;
  onPainPointsChange: (v: string) => void;
  objections: string;
  onObjectionsChange: (v: string) => void;
  triggerEvents: string;
  onTriggerEventsChange: (v: string) => void;
  onBack: () => void;
  onContinue: () => void;
  busy: boolean;
  canSubmit: boolean;
  submitDisabledHint?: string | null;
  docFiles: { id: string; file: File }[];
  docUploadError: string | null;
  onAddDocFiles: (files: FileList | null) => void;
  onRemoveDocFile: (id: string) => void;
  controlledWizardIndex?: number;
  onWizardIndexChange?: (index: number) => void;
}

export function TeamIcpStep({
  icpSummary,
  onIcpSummaryChange,
  primaryBuyer,
  onPrimaryBuyerChange,
  secondaryPersonas,
  onSecondaryPersonasChange,
  painPoints,
  onPainPointsChange,
  objections,
  onObjectionsChange,
  triggerEvents,
  onTriggerEventsChange,
  onBack,
  onContinue,
  busy,
  canSubmit,
  submitDisabledHint = null,
  docFiles,
  docUploadError,
  onAddDocFiles,
  onRemoveDocFile,
  controlledWizardIndex,
  onWizardIndexChange,
}: TeamIcpStepProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const openDocPicker = () => fileInputRef.current?.click();

  const [internalWizard, setInternalWizard] = useState(0);
  const wizControlled = controlledWizardIndex !== undefined;
  const wizardIndex = wizControlled ? controlledWizardIndex : internalWizard;

  const setWizardIndex = (update: number | ((prev: number) => number)) => {
    const cur = wizardIndex;
    let next = typeof update === 'function' ? update(cur) : update;
    if (next < 0) next = 0;
    if (next > REVIEW_INDEX) next = REVIEW_INDEX;
    if (!wizControlled) setInternalWizard(next);
    onWizardIndexChange?.(next);
  };

  const [maxReachedStep, setMaxReachedStep] = useState(0);

  const payload = {
    icpSummary,
    primaryBuyer,
    secondaryPersonas,
    painPoints,
    objections,
    triggerEvents,
  };

  useEffect(() => {
    setMaxReachedStep((m) => Math.max(m, wizardIndex));
  }, [wizardIndex]);

  const isReview = wizardIndex === REVIEW_INDEX;
  const isLastQuestion = wizardIndex === QUESTION_COUNT - 1;
  const currentValid =
    !isReview && wizardIndex < QUESTION_COUNT ? isStepValid(wizardIndex, payload) : true;

  const forwardDisabled = isReview
    ? !canSubmit || busy
    : isLastQuestion
      ? !isStepValid(QUESTION_COUNT - 1, payload)
      : !currentValid;

  const goForward = () => {
    if (isReview) {
      void onContinue();
      return;
    }
    if (isLastQuestion) {
      if (!isStepValid(QUESTION_COUNT - 1, payload)) return;
      setWizardIndex(REVIEW_INDEX);
      return;
    }
    if (!currentValid) return;
    setWizardIndex((i) => i + 1);
  };

  const goPrevQuestion = () => {
    if (isReview) {
      setWizardIndex(QUESTION_COUNT - 1);
      return;
    }
    if (wizardIndex > 0) {
      setWizardIndex((i) => i - 1);
      return;
    }
    onBack();
  };

  const meta = !isReview ? WIZARD_STEPS[wizardIndex] : null;

  const rowsForStep = (idx: number): number => {
    switch (idx) {
      case 0:
        return 5;
      case 1:
        return 4;
      case 2:
        return 4;
      case 3:
        return 5;
      case 4:
        return 5;
      case 5:
        return 4;
      default:
        return 4;
    }
  };

  const icpFieldValue = (idx: number): string => {
    switch (idx) {
      case 0:
        return icpSummary;
      case 1:
        return primaryBuyer;
      case 2:
        return secondaryPersonas;
      case 3:
        return painPoints;
      case 4:
        return objections;
      default:
        return triggerEvents;
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden px-4 sm:px-6">
      <TeamOnboardingHiddenDocInput inputRef={fileInputRef} onAddFiles={onAddDocFiles} />
      <div className="w-full shrink-0 pb-6 sm:pb-7">
        <button
          type="button"
          className="mb-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
          onClick={goPrevQuestion}
          disabled={busy}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Back
        </button>
        <h1 className="mt-1.5 min-h-[1.25rem] w-full text-[13px] font-semibold uppercase leading-normal tracking-[0.1em] text-black dark:text-[color:var(--t1)] sm:min-h-[1.35rem] sm:text-[14px]">
          How they sell
        </h1>
        <p className="mt-4 w-full max-w-4xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:mt-5 sm:text-[14px] sm:leading-relaxed">
          Without this, practice defaults to generic buyers and weak roleplay. Keep it concrete.
        </p>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5 sm:mb-3.5" role="navigation" aria-label="ICP questions">
        {Array.from({ length: NAV_DOT_COUNT }).map((_, i) => (
          <button
            key={i}
            type="button"
            aria-current={wizardIndex === i ? 'step' : undefined}
            aria-label={i === REVIEW_INDEX ? 'Review answers' : `Question ${i + 1}`}
            disabled={i > maxReachedStep}
            onClick={() => { if (i <= maxReachedStep) setWizardIndex(i); }}
            className={cn(
              'h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--onb-blue)]/40',
              wizardIndex === i
                ? 'w-6 bg-[color:var(--onb-blue)]'
                : 'w-1.5 bg-[color:var(--t3)] opacity-40',
              i <= maxReachedStep ? 'cursor-pointer' : 'cursor-not-allowed opacity-20',
            )}
          />
        ))}
      </div>

      <div className="flex min-h-0 w-full max-w-full flex-1 flex-col overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {!isReview && meta ? (
            <>
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-[11px] font-medium text-[color:var(--t2)]">
              Question {wizardIndex + 1}
              <span className="text-[color:var(--t3)]"> of {QUESTION_COUNT}</span>
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-black dark:text-[color:var(--t1)]">
              {meta.microLabel}
            </span>
          </div>

          <h2 className="text-[1.25rem] font-semibold leading-snug tracking-[-0.025em] text-black dark:text-[color:var(--t1)] sm:text-[1.35rem]">
            {meta.title}
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)] sm:text-[14px]">
            {meta.hint}
          </p>

          <div className="mt-4 sm:mt-5">
            <div className="relative">
              <textarea
                id={`b3-field-${wizardIndex}`}
                rows={rowsForStep(wizardIndex)}
                value={icpFieldValue(wizardIndex)}
                onChange={(e) => {
                  const v = e.target.value;
                  if (wizardIndex === 0) onIcpSummaryChange(v);
                  else if (wizardIndex === 1) onPrimaryBuyerChange(v);
                  else if (wizardIndex === 2) onSecondaryPersonasChange(v);
                  else if (wizardIndex === 3) onPainPointsChange(v);
                  else if (wizardIndex === 4) onObjectionsChange(v);
                  else onTriggerEventsChange(v);
                }}
                className={cn(onbQuizInputCls(), 'min-h-[120px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder={
                  wizardIndex === 0
                    ? 'e.g. US B2B SaaS, 100–800 employees…'
                    : wizardIndex === 1
                      ? 'What they care about on the first call…'
                      : wizardIndex === 2
                        ? 'Short bullets or one per line.'
                        : wizardIndex === 3
                          ? '1. …\n2. …\n3. …'
                          : wizardIndex === 4
                            ? 'One per line, or split with commas or | (e.g. Budget pushback | “We’re happy with the status quo”).'
                            : 'Bullets are fine.'
                }
              />
              <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
            </div>
          </div>
            </>
          ) : (
            <div className="pb-1 text-left">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-black dark:text-[color:var(--t1)]">
                Ready to continue
              </p>
              <h2 className="mt-2 text-[1.35rem] font-semibold leading-snug tracking-[-0.025em] text-black dark:text-[color:var(--t1)] sm:text-[1.45rem]">
                Review your ICP
              </h2>
              <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:text-[14px]">
                Each card shows the question and your answer. Tap edit on a card to change it, or continue when
                everything looks right.
              </p>
              <div className="mt-6 flex flex-col gap-3 sm:gap-3.5">
                {WIZARD_STEPS.map((step, i) => (
                  <TeamBlockReviewRow
                    key={step.microLabel}
                    sectionLabel={step.microLabel}
                    questionTitle={step.title}
                    valueDisplay={icpFieldValue(i)}
                    onEdit={() => setWizardIndex(i)}
                    valueClassName="whitespace-pre-wrap break-words"
                  />
                ))}
              </div>
            </div>
          )}

          <TeamOnboardingDocChips
            docFiles={docFiles}
            onRemoveDoc={onRemoveDocFile}
            docUploadError={docUploadError}
          />
        </div>

        <div className="shrink-0 bg-[color:var(--s2)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:px-5 sm:pt-4 sm:pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
          {!canSubmit && !busy && isReview && submitDisabledHint ? (
            <p className="mb-2 text-[11px] leading-snug text-[color:var(--t3)]" role="status">
              {submitDisabledHint}
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={goPrevQuestion}
              disabled={(wizardIndex === 0 && !isReview) || busy}
              className="inline-flex h-11 min-w-[92px] items-center justify-center gap-1.5 rounded-2xl bg-[color:var(--s3)] px-4 text-[14px] font-semibold text-[color:var(--t1)] ring-1 ring-[color:rgba(255,255,255,0.08)] transition-[background-color,opacity] hover:bg-[color:color-mix(in_oklab,var(--s3)_50%,var(--s4)_50%)] disabled:pointer-events-none disabled:opacity-35"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
              Previous
            </button>
            <button
              type="button"
              onClick={goForward}
              disabled={forwardDisabled}
              title={isReview && !canSubmit && !busy && submitDisabledHint ? submitDisabledHint : undefined}
              className="inline-flex h-11 min-w-[100px] items-center justify-center gap-1.5 rounded-2xl bg-[color:var(--onb-blue)] px-5 text-[14px] font-semibold text-white shadow-none transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-40"
            >
              {busy && isReview ? (
                <>
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                  Saving…
                </>
              ) : (
                <>
                  {isReview ? 'Continue' : isLastQuestion ? 'Review' : 'Next'}
                  {!busy ? <ArrowRight className="h-4 w-4 shrink-0" aria-hidden /> : null}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
