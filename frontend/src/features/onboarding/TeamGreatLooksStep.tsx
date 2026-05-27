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
import { MAX_ONBOARDING_TEXT_WORDS, countWords, wordsOverLimit } from '@/features/onboarding/onbWordLimit';

const WIZARD_STEPS = [
  {
    microLabel: 'Top performers',
    title: 'Describe your best rep or employee in 3–4 sentences',
    hint: 'What do they do differently day to day? This becomes the behavioral anchor for coaching.',
  },
  {
    microLabel: 'Metrics',
    title: 'What are they measured on?',
    hint: 'Quota, calls per day, NPS, time-to-value — whatever your team actually optimizes for.',
  },
  {
    microLabel: 'Ramp & failure',
    title: 'Biggest reason new hires fail or take too long to ramp',
    hint: 'Honest signal for the modules we prioritize first.',
  },
  {
    microLabel: 'Win story',
    title: 'A real example of a won deal or success (optional)',
    hint: 'Even a short anecdote gives reps realistic success patterns to mirror.',
  },
  {
    microLabel: 'Loss story',
    title: 'A real example of a lost deal or miss (optional)',
    hint: 'Powers the most realistic objection-handling scenarios.',
  },
] as const;

const QUESTION_COUNT = WIZARD_STEPS.length;
const REVIEW_INDEX = QUESTION_COUNT;
const NAV_DOT_COUNT = QUESTION_COUNT + 1;

function isStepValid(
  idx: number,
  p: {
    topPerformer: string;
    keyMetrics: string;
    newHireFailure: string;
    winStory: string;
    lossStory: string;
  },
): boolean {
  const over = (s: string) => wordsOverLimit(s) > 0;
  switch (idx) {
    case 0:
      return p.topPerformer.trim().length >= 40 && !over(p.topPerformer);
    case 1:
      return p.keyMetrics.trim().length >= 12 && !over(p.keyMetrics);
    case 2:
      return p.newHireFailure.trim().length >= 20 && !over(p.newHireFailure);
    case 3:
      return !p.winStory.trim() || !over(p.winStory);
    case 4:
      return !p.lossStory.trim() || !over(p.lossStory);
    default:
      return false;
  }
}

export interface TeamGreatLooksStepProps {
  topPerformer: string;
  onTopPerformerChange: (v: string) => void;
  keyMetrics: string;
  onKeyMetricsChange: (v: string) => void;
  newHireFailure: string;
  onNewHireFailureChange: (v: string) => void;
  winStory: string;
  onWinStoryChange: (v: string) => void;
  lossStory: string;
  onLossStoryChange: (v: string) => void;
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

export function TeamGreatLooksStep({
  topPerformer,
  onTopPerformerChange,
  keyMetrics,
  onKeyMetricsChange,
  newHireFailure,
  onNewHireFailureChange,
  winStory,
  onWinStoryChange,
  lossStory,
  onLossStoryChange,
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
}: TeamGreatLooksStepProps) {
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
    topPerformer,
    keyMetrics,
    newHireFailure,
    winStory,
    lossStory,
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

  const wordHint = (s: string) => {
    const w = countWords(s);
    const over = wordsOverLimit(s);
    if (over > 0) {
      return (
        <p className="mt-1 text-[11px] text-amber-500/95" role="status">
          {over} word{over === 1 ? '' : 's'} over {MAX_ONBOARDING_TEXT_WORDS} — shorten your answer or attach a PDF/DOCX
          instead.
        </p>
      );
    }
    return (
      <p className="mt-1 text-[11px] text-[color:var(--t3)]">
        {w} / {MAX_ONBOARDING_TEXT_WORDS} words
      </p>
    );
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
          What &quot;Great&quot; Looks Like
        </h1>
        <p className="mt-4 w-full max-w-4xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:mt-5 sm:text-[14px] sm:leading-relaxed">
          Align coaching and drills with how your best people actually work — not generic scripts.
        </p>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5 sm:mb-3.5" role="navigation" aria-label="Great looks questions">
        {Array.from({ length: NAV_DOT_COUNT }).map((_, i) => (
          <button
            key={i}
            type="button"
            aria-current={wizardIndex === i ? 'step' : undefined}
            aria-label={i === REVIEW_INDEX ? 'Review answers' : `Question ${i + 1}`}
            disabled={i > maxReachedStep}
            onClick={() => {
              if (i <= maxReachedStep) setWizardIndex(i);
            }}
            className={cn(
              'h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--onb-blue)]/40',
              wizardIndex === i ? 'w-6 bg-[color:var(--onb-blue)]' : 'w-1.5 bg-[color:var(--t3)] opacity-40',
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
            {wizardIndex === 0 ? (
              <div className="relative">
                <textarea
                  rows={6}
                  value={topPerformer}
                  onChange={(e) => onTopPerformerChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[140px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder="Name behaviors, habits, and outcomes your top people deliver…"
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                {wordHint(topPerformer)}
              </div>
            ) : null}
            {wizardIndex === 1 ? (
              <div className="relative">
                <textarea
                  rows={5}
                  value={keyMetrics}
                  onChange={(e) => onKeyMetricsChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[120px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder="e.g. quota %, pipeline coverage, SQLs/week…"
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                {wordHint(keyMetrics)}
              </div>
            ) : null}
            {wizardIndex === 2 ? (
              <div className="relative">
                <textarea
                  rows={6}
                  value={newHireFailure}
                  onChange={(e) => onNewHireFailureChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[140px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder="Where ramp breaks — messaging, discovery, process, tools…"
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                {wordHint(newHireFailure)}
              </div>
            ) : null}
            {wizardIndex === 3 ? (
              <div className="relative">
                <textarea
                  rows={6}
                  value={winStory}
                  onChange={(e) => onWinStoryChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[140px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder="Optional — names redacted is fine."
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                {wordHint(winStory)}
              </div>
            ) : null}
            {wizardIndex === 4 ? (
              <div className="relative">
                <textarea
                  rows={6}
                  value={lossStory}
                  onChange={(e) => onLossStoryChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[140px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder="Optional — helps realism in objection scenarios."
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                {wordHint(lossStory)}
              </div>
            ) : null}
          </div>
          </>
          ) : (
            <div className="pb-1 text-left">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-black dark:text-[color:var(--t1)]">
                Ready to continue
              </p>
              <h2 className="mt-2 text-[1.35rem] font-semibold leading-snug tracking-[-0.025em] text-black dark:text-[color:var(--t1)] sm:text-[1.45rem]">
                Review what &quot;great&quot; looks like
              </h2>
              <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:text-[14px]">
                Each card shows the question and your answer. Tap edit on a card to change it, then continue when it
                reflects your team.
              </p>
              <div className="mt-6 flex flex-col gap-3 sm:gap-3.5">
                {WIZARD_STEPS.map((step, i) => (
                  <TeamBlockReviewRow
                    key={step.microLabel}
                    sectionLabel={step.microLabel}
                    questionTitle={step.title}
                    valueDisplay={
                      i === 0
                        ? topPerformer
                        : i === 1
                          ? keyMetrics
                          : i === 2
                            ? newHireFailure
                            : i === 3
                              ? winStory || '—'
                              : lossStory || '—'
                    }
                    onEdit={() => setWizardIndex(i)}
                    valueClassName={i <= 2 || (i === 3 && winStory) || (i === 4 && lossStory) ? 'whitespace-pre-wrap break-words' : undefined}
                  />
                ))}
              </div>
            </div>
          )}

          <TeamOnboardingDocChips docFiles={docFiles} onRemoveDoc={onRemoveDocFile} docUploadError={docUploadError} />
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
