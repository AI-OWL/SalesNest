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
import { wordsOverLimit } from '@/features/onboarding/onbWordLimit';
import { answerHasRealContent } from '@/features/onboarding/onbAnswerGuards';
import { OnboardingWordCount } from '@/features/onboarding/OnboardingWordCount';
import { OnboardingQuestionCounter } from '@/features/onboarding/onboardingWizardChrome';
import { OnboardingSuggestionField } from '@/features/onboarding/OnboardingSuggestionField';
import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import { onbWizardNextBtn, onbWizardPrevBtn, onbWizardQuestionTitle } from '@/app/onboarding/onboardingBlockTheme';
import {
  handleReviewEditGoPrev,
  reviewEditBackLabel,
  reviewEditForwardLabel,
} from '@/features/onboarding/teamOnboardingReviewEditNav';
import { formatTopPerformerWithMetrics, formatWinLossStory } from '@/features/onboarding/teamOnboardingCondensedFields';

const WIZARD_STEPS = [
  {
    microLabel: 'Top performers',
    title: 'Best rep and how they are measured',
    hint: 'What your best (or ideal) rep does differently day to day, and what performance is scored on — quota, retention, CSAT, billable hours, etc.',
  },
  {
    microLabel: 'Ramp & failure',
    title: 'Biggest reason new hires fail or take too long to ramp',
    hint: 'Honest signal for the modules we prioritize first — messaging, discovery, process, tools, or industry knowledge.',
  },
  {
    microLabel: 'Deal story',
    title: 'One deal that went well or badly (optional)',
    hint: 'A short win or loss anecdote powers realistic scenarios. Names redacted is fine — skip if you prefer.',
  },
] as const;

const QUESTION_COUNT = WIZARD_STEPS.length;
const REVIEW_INDEX = QUESTION_COUNT;
const NAV_DOT_COUNT = QUESTION_COUNT + 1;

/** Plain-language reason a question is not yet complete (shown when the user taps a blocked Next). */
function greatBlockHint(idx: number): string {
  if (idx === 0) return 'Describe your top performer and how performance is measured.';
  if (idx === 1) return 'Add the biggest reason new hires fail or take too long to ramp.';
  return 'Complete this question to continue.';
}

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
      return (
        answerHasRealContent(p.topPerformer, 40) &&
        !over(p.topPerformer) &&
        answerHasRealContent(p.keyMetrics, 12) &&
        !over(p.keyMetrics)
      );
    case 1:
      return answerHasRealContent(p.newHireFailure, 20) && !over(p.newHireFailure);
    case 2:
      return (
        (!p.winStory.trim() && !p.lossStory.trim()) ||
        ((!p.winStory.trim() || !over(p.winStory)) && (!p.lossStory.trim() || !over(p.lossStory)))
      );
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
  /** Finish onboarding later — training modules can be tuned after DNA is generated. */
  onSkip?: () => void;
  busy: boolean;
  canSubmit: boolean;
  submitDisabledHint?: string | null;
  docFiles: { id: string; file: File }[];
  docUploadError: string | null;
  onAddDocFiles: (files: FileList | null) => void;
  onRemoveDocFile: (id: string) => void;
  controlledWizardIndex?: number;
  onWizardIndexChange?: (index: number) => void;
  returnToFinalReview?: boolean;
  suggestionContext?: OnboardingSuggestionContext | null;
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
  onSkip,
  busy,
  canSubmit,
  submitDisabledHint = null,
  docFiles,
  docUploadError,
  onAddDocFiles,
  onRemoveDocFile,
  controlledWizardIndex,
  onWizardIndexChange,
  returnToFinalReview,
  suggestionContext,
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

  const [attempted, setAttempted] = useState(false);
  useEffect(() => { setAttempted(false); }, [wizardIndex]);

  const isReview = wizardIndex === REVIEW_INDEX;
  const isLastQuestion = wizardIndex === QUESTION_COUNT - 1;
  const currentValid =
    !isReview && wizardIndex < QUESTION_COUNT ? isStepValid(wizardIndex, payload) : true;

  /** Why the Next/Continue action is blocked right now (null = good to go). */
  const blockedReason = busy
    ? null
    : returnToFinalReview
      ? currentValid
        ? null
        : greatBlockHint(wizardIndex)
      : isReview
        ? canSubmit
          ? null
          : submitDisabledHint ?? 'Complete the earlier questions to continue.'
        : !currentValid
          ? greatBlockHint(wizardIndex)
          : null;

  const goForward = () => {
    if (busy) return;
    if (blockedReason) {
      setAttempted(true);
      return;
    }
    if (returnToFinalReview || isReview) {
      void onContinue();
      return;
    }
    if (isLastQuestion) {
      setWizardIndex(REVIEW_INDEX);
      return;
    }
    setWizardIndex((i) => i + 1);
  };

  const goPrevQuestion = () => {
    handleReviewEditGoPrev(returnToFinalReview, onBack, () => {
      if (isReview) {
        setWizardIndex(QUESTION_COUNT - 1);
        return;
      }
      if (wizardIndex > 0) {
        setWizardIndex((i) => i - 1);
        return;
      }
      onBack();
    });
  };

  const meta = !isReview ? WIZARD_STEPS[wizardIndex] : null;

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
          {reviewEditBackLabel(returnToFinalReview)}
        </button>
        <h1 className="mt-1.5 min-h-[1.25rem] w-full text-[13px] font-semibold uppercase leading-normal tracking-[0.1em] text-black dark:text-[color:var(--t1)] sm:min-h-[1.35rem] sm:text-[14px]">
          Training customization
        </h1>
        <p className="mt-4 w-full max-w-4xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:mt-5 sm:text-[14px] sm:leading-relaxed">
          Optional now — tell us how top reps work so drills feel native. You can refine modules anytime after DNA is
          generated.
        </p>
        {onSkip && !returnToFinalReview ? (
          <button
            type="button"
            onClick={onSkip}
            disabled={busy}
            className="mt-3 text-[12px] font-medium text-[color:var(--onb-blue)] underline-offset-2 hover:underline disabled:opacity-50"
          >
            Skip for now — customize training later
          </button>
        ) : null}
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
            <OnboardingQuestionCounter
              questionIndex={wizardIndex}
              questionTotal={QUESTION_COUNT}
              sectionHint="this section"
            />
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-black dark:text-[color:var(--t1)]">
              {meta.microLabel}
            </span>
          </div>

          <h2 className={onbWizardQuestionTitle}>{meta.title}</h2>
          <p className="mt-1.5 max-w-prose text-[13px] leading-relaxed text-[color:var(--t2)]">
            {meta.hint}
          </p>

          <div className="mt-4">
            {wizardIndex === 0 ? (
              <div className="space-y-4">
                <div className="relative">
                  <label htmlFor="b4-top" className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]">
                    Behaviors
                  </label>
                  {suggestionContext ? (
                    <OnboardingSuggestionField
                      stepKey="training"
                      questionKey="top_performer_description"
                      context={suggestionContext}
                      value={topPerformer}
                      onChange={onTopPerformerChange}
                      rows={5}
                      placeholder="Best rep today, or the ideal rep you would hire — habits and outcomes they deliver…"
                      disabled={busy}
                      expandTitle="Top performer behaviors"
                      attachControl={<TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />}
                    />
                  ) : (
                    <>
                      <textarea
                        id="b4-top"
                        rows={5}
                        value={topPerformer}
                        onChange={(e) => onTopPerformerChange(e.target.value)}
                        className={cn(onbQuizInputCls(), 'min-h-[120px] resize-none', teamOnboardingTextareaAttachPad)}
                        placeholder="Best rep today, or the ideal rep you would hire — habits and outcomes they deliver…"
                      />
                      <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                      <OnboardingWordCount text={topPerformer} />
                    </>
                  )}
                </div>
                <div className="relative">
                  <label htmlFor="b4-metrics" className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]">
                    Measured on
                  </label>
                  {suggestionContext ? (
                    <OnboardingSuggestionField
                      stepKey="training"
                      questionKey="key_metrics"
                      context={suggestionContext}
                      value={keyMetrics}
                      onChange={onKeyMetricsChange}
                      rows={4}
                      placeholder="e.g. closed revenue, renewal rate, CSAT/NPS, course completion %, billable hours…"
                      disabled={busy}
                      expandTitle="Key metrics"
                    />
                  ) : (
                    <>
                      <textarea
                        id="b4-metrics"
                        rows={4}
                        value={keyMetrics}
                        onChange={(e) => onKeyMetricsChange(e.target.value)}
                        className={cn(onbQuizInputCls(), 'min-h-[100px] resize-none', teamOnboardingTextareaAttachPad)}
                        placeholder="e.g. closed revenue, renewal rate, CSAT/NPS, course completion %, billable hours…"
                      />
                      <OnboardingWordCount text={keyMetrics} />
                    </>
                  )}
                </div>
              </div>
            ) : null}
            {wizardIndex === 1 ? (
              suggestionContext ? (
                <OnboardingSuggestionField
                  stepKey="training"
                  questionKey="new_hire_failure_reasons"
                  context={suggestionContext}
                  value={newHireFailure}
                  onChange={onNewHireFailureChange}
                  rows={6}
                  placeholder="Where ramp breaks — messaging, discovery, process, tools…"
                  disabled={busy}
                  expandTitle="New hire ramp challenges"
                  attachControl={<TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />}
                />
              ) : (
                <div className="relative">
                  <textarea
                    rows={6}
                    value={newHireFailure}
                    onChange={(e) => onNewHireFailureChange(e.target.value)}
                    className={cn(onbQuizInputCls(), 'min-h-[140px] resize-none', teamOnboardingTextareaAttachPad)}
                    placeholder="Where ramp breaks — messaging, discovery, process, tools…"
                  />
                  <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                  <OnboardingWordCount text={newHireFailure} />
                </div>
              )
            ) : null}
            {wizardIndex === 2 ? (
              <div className="space-y-4">
                <div className="relative">
                  <label htmlFor="b4-win" className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]">
                    Won / success (optional)
                  </label>
                  <textarea
                    id="b4-win"
                    rows={4}
                    value={winStory}
                    onChange={(e) => onWinStoryChange(e.target.value)}
                    className={cn(onbQuizInputCls(), 'min-h-[100px] resize-none', teamOnboardingTextareaAttachPad)}
                    placeholder="What happened, what worked. Names redacted is fine."
                  />
                  <OnboardingWordCount text={winStory} />
                </div>
                <div className="relative">
                  <label htmlFor="b4-loss" className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]">
                    Lost / miss (optional)
                  </label>
                  <textarea
                    id="b4-loss"
                    rows={4}
                    value={lossStory}
                    onChange={(e) => onLossStoryChange(e.target.value)}
                    className={cn(onbQuizInputCls(), 'min-h-[100px] resize-none', teamOnboardingTextareaAttachPad)}
                    placeholder="What went wrong and the lesson. Names redacted is fine."
                  />
                  <OnboardingWordCount text={lossStory} />
                </div>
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
                        ? formatTopPerformerWithMetrics(topPerformer, keyMetrics)
                        : i === 1
                          ? newHireFailure
                          : formatWinLossStory(winStory, lossStory)
                    }
                    onEdit={() => setWizardIndex(i)}
                    valueClassName="whitespace-pre-wrap break-words"
                  />
                ))}
              </div>
            </div>
          )}

          <TeamOnboardingDocChips docFiles={docFiles} onRemoveDoc={onRemoveDocFile} docUploadError={docUploadError} />
        </div>

        <div className="shrink-0 bg-[color:var(--s2)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] sm:px-5 sm:pt-4 sm:pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
          {attempted && blockedReason ? (
            <p className="mb-2 text-[11px] font-medium leading-snug text-[color:var(--r,#ef4444)]" role="alert">
              {blockedReason}
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={goPrevQuestion}
              disabled={(wizardIndex === 0 && !isReview) || busy}
              className={onbWizardPrevBtn}
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
              Previous
            </button>
            <button
              type="button"
              onClick={goForward}
              disabled={busy}
              className={onbWizardNextBtn}
            >
              {busy && isReview ? (
                <>
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                  Saving…
                </>
              ) : (
                <>
                  {reviewEditForwardLabel(returnToFinalReview, isReview, isLastQuestion)}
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
