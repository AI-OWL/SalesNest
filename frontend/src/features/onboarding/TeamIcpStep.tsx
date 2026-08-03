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
import { OnboardingSuggestionField } from '@/features/onboarding/OnboardingSuggestionField';
import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import {
  handleReviewEditGoPrev,
  reviewEditBackLabel,
  reviewEditForwardLabel,
} from '@/features/onboarding/teamOnboardingReviewEditNav';
import { answerHasRealContent } from '@/features/onboarding/onbAnswerGuards';
import { OnboardingWordCount } from '@/features/onboarding/OnboardingWordCount';
import { OnboardingQuestionCounter } from '@/features/onboarding/onboardingWizardChrome';
import { onbWizardNextBtn, onbWizardPrevBtn, onbWizardQuestionTitle } from '@/app/onboarding/onboardingBlockTheme';
import {
  formatPrimaryBuyerPersona,
  objectionsStepValid,
  primaryBuyerStepValid,
} from '@/features/onboarding/teamIcpFieldHelpers';
import { formatBuyerNuance, formatIcpAndBuyer } from '@/features/onboarding/teamOnboardingCondensedFields';

const ICP_QUESTION_KEYS = [
  'ideal_customer_profile',
  'pain_points',
  'common_objections',
  'secondary_personas',
] as const;

const WIZARD_STEPS = [
  {
    microLabel: 'ICP & buyer',
    title: 'Ideal account and primary buyer',
    hint: 'Describe the account (industry, size, geography), then who signs or says yes and what they need on the first call.',
  },
  {
    microLabel: 'Pain points',
    title: 'What pains drive them to you?',
    hint: 'Problems before they buy , drives discovery and pitch drills.',
  },
  {
    microLabel: 'Objections',
    title: 'What objections do you hear most?',
    hint: 'One pair per line: objection | how you handle it. Rebuttals power role-play coaching.',
  },
  {
    microLabel: 'Buyer nuance',
    title: 'Other personas & triggers (optional)',
    hint: 'Who else is in the deal and what makes them buy now , skip if unsure.',
  },
] as const;

const QUESTION_COUNT = WIZARD_STEPS.length;
const REVIEW_INDEX = QUESTION_COUNT;
const NAV_DOT_COUNT = QUESTION_COUNT + 1;

/** Plain-language reason a question is not yet complete (shown when the user taps a blocked Next). */
function icpBlockHint(idx: number): string {
  if (idx === 0) return 'Describe your ideal account and primary buyer , role plus what they need on the first call.';
  if (idx === 1) return 'List the main pain points that drive customers to you.';
  if (idx === 2) return 'Add at least one objection and how you handle it (objection | response).';
  return 'Complete this question to continue.';
}

function isStepValid(
  idx: number,
  p: {
    icpSummary: string;
    primaryBuyerRole: string;
    primaryBuyerCares: string;
    secondaryPersonas: string;
    painPoints: string;
    objections: string;
    triggerEvents: string;
  },
): boolean {
  switch (idx) {
    case 0:
      return answerHasRealContent(p.icpSummary, 20) && primaryBuyerStepValid(p.primaryBuyerRole, p.primaryBuyerCares);
    case 1:
      return answerHasRealContent(p.painPoints, 20);
    case 2:
      return objectionsStepValid(p.objections);
    case 3:
      return true;
    default:
      return false;
  }
}

export interface TeamIcpStepProps {
  icpSummary: string;
  onIcpSummaryChange: (v: string) => void;
  primaryBuyerRole: string;
  onPrimaryBuyerRoleChange: (v: string) => void;
  primaryBuyerCares: string;
  onPrimaryBuyerCaresChange: (v: string) => void;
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
  suggestionContext?: OnboardingSuggestionContext;
  returnToFinalReview?: boolean;
}

export function TeamIcpStep({
  icpSummary,
  onIcpSummaryChange,
  primaryBuyerRole,
  onPrimaryBuyerRoleChange,
  primaryBuyerCares,
  onPrimaryBuyerCaresChange,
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
  suggestionContext,
  returnToFinalReview,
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
    primaryBuyerRole,
    primaryBuyerCares,
    secondaryPersonas,
    painPoints,
    objections,
    triggerEvents,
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
        : icpBlockHint(wizardIndex)
      : isReview
        ? canSubmit
          ? null
          : submitDisabledHint ?? 'Complete the earlier questions to continue.'
        : !currentValid
          ? icpBlockHint(wizardIndex)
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

  const rowsForStep = (idx: number): number => {
    switch (idx) {
      case 0:
        return 4;
      case 1:
        return 5;
      case 2:
        return 5;
      default:
        return 4;
    }
  };

  const icpFieldValue = (idx: number): string => {
    switch (idx) {
      case 0:
        return formatIcpAndBuyer(icpSummary, primaryBuyerRole, primaryBuyerCares);
      case 1:
        return painPoints;
      case 2:
        return objections;
      default: {
        const nuance = formatBuyerNuance(secondaryPersonas, triggerEvents);
        return nuance.trim() || ', (skipped)';
      }
    }
  };

  const renderPrimaryBuyerFields = () => {
    if (suggestionContext) {
      return (
        <div className="space-y-4">
          <div>
            <label
              htmlFor="b3-buyer-role-suggest"
              className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]"
            >
              Role + seniority
            </label>
            <OnboardingSuggestionField
              stepKey="icp"
              questionKey="primary_buyer_role"
              context={suggestionContext}
              value={primaryBuyerRole}
              onChange={onPrimaryBuyerRoleChange}
              rows={2}
            />
          </div>
          <div>
            <label
              htmlFor="b3-buyer-cares"
              className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]"
            >
              What they care about on the first call
            </label>
            <OnboardingSuggestionField
              stepKey="icp"
              questionKey="primary_buyer_first_call_priorities"
              context={suggestionContext}
              value={primaryBuyerCares}
              onChange={onPrimaryBuyerCaresChange}
              rows={4}
            />
          </div>
        </div>
      );
    }
    return (
      <div className="space-y-4">
        <div>
          <label htmlFor="b3-buyer-role" className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]">
            Role + seniority
          </label>
          <input
            id="b3-buyer-role"
            type="text"
            value={primaryBuyerRole}
            onChange={(e) => onPrimaryBuyerRoleChange(e.target.value)}
            className={onbQuizInputCls()}
            placeholder="e.g. Owner-operator, 12-person HVAC company; or VP Sales, 200-person SaaS"
          />
        </div>
        <div>
          <label htmlFor="b3-buyer-cares" className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]">
            What they care about on the first call
          </label>
          <textarea
            id="b3-buyer-cares"
            rows={4}
            value={primaryBuyerCares}
            onChange={(e) => onPrimaryBuyerCaresChange(e.target.value)}
            className={cn(onbQuizInputCls(), 'min-h-[100px] resize-none')}
            placeholder="e.g. Fast install timeline, predictable monthly cost, proof it works for shops their size"
          />
          <OnboardingWordCount text={primaryBuyerCares} />
        </div>
      </div>
    );
  };

  const renderObjectionsField = () => {
    const field = (
      <textarea
        id="b3-objections"
        rows={6}
        value={objections}
        onChange={(e) => onObjectionsChange(e.target.value)}
        className={cn(onbQuizInputCls(), 'min-h-[140px] resize-none', teamOnboardingTextareaAttachPad)}
        placeholder={
          'One pair per line:\nBudget is tight | We map payback inside 90 days with similar customers\nWe already have a vendor | We plug gaps they miss on onboarding and support'
        }
      />
    );
    if (suggestionContext) {
      return (
        <OnboardingSuggestionField
          stepKey="icp"
          questionKey="common_objections"
          context={suggestionContext}
          value={objections}
          onChange={onObjectionsChange}
          rows={6}
        />
      );
    }
    return (
      <div className="relative">
        {field}
        <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
        <OnboardingWordCount text={objections} />
      </div>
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
          {reviewEditBackLabel(returnToFinalReview)}
        </button>
        <h1 className="mt-1.5 min-h-[1.25rem] w-full text-[13px] font-semibold uppercase leading-normal tracking-[0.1em] text-black dark:text-[color:var(--t1)] sm:min-h-[1.35rem] sm:text-[14px]">
          Ideal customer profile
        </h1>
        <p className="mt-4 w-full max-w-4xl text-[13px] leading-relaxed text-[color:var(--t2)] sm:mt-5 sm:text-[14px] sm:leading-relaxed">
          Who you sell to and what they care about , use AI suggestions from your company profile or enter your own.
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
                {suggestionContext ? (
                  <OnboardingSuggestionField
                    stepKey="icp"
                    questionKey="ideal_customer_profile"
                    context={suggestionContext}
                    value={icpSummary}
                    onChange={onIcpSummaryChange}
                    rows={4}
                  />
                ) : (
                  <div className="relative">
                    <label htmlFor="b3-icp" className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]">
                      Ideal account
                    </label>
                    <textarea
                      id="b3-icp"
                      rows={4}
                      value={icpSummary}
                      onChange={(e) => onIcpSummaryChange(e.target.value)}
                      className={cn(onbQuizInputCls(), 'min-h-[100px] resize-none', teamOnboardingTextareaAttachPad)}
                      placeholder="e.g. Regional employers, 50 to 500 staff; or mid-market manufacturers in the Midwest"
                    />
                    <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                    <OnboardingWordCount text={icpSummary} />
                  </div>
                )}
                {renderPrimaryBuyerFields()}
              </div>
            ) : wizardIndex === 2 ? (
              renderObjectionsField()
            ) : wizardIndex === 3 ? (
              <div className="space-y-4">
                <div>
                  <label htmlFor="b3-secondary" className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]">
                    Who else is in the deal?
                  </label>
                  <textarea
                    id="b3-secondary"
                    rows={3}
                    value={secondaryPersonas}
                    onChange={(e) => onSecondaryPersonasChange(e.target.value)}
                    className={cn(onbQuizInputCls(), 'min-h-[80px] resize-none')}
                    placeholder="e.g. Ops manager, spouse co-owner, procurement on larger deals"
                  />
                </div>
                <div>
                  <label htmlFor="b3-triggers" className="mb-1.5 block text-[11px] font-medium text-[color:var(--t2)]">
                    Trigger events
                  </label>
                  <textarea
                    id="b3-triggers"
                    rows={3}
                    value={triggerEvents}
                    onChange={(e) => onTriggerEventsChange(e.target.value)}
                    className={cn(onbQuizInputCls(), 'min-h-[80px] resize-none')}
                    placeholder="Funding, growth spikes, leadership changes, compliance deadlines…"
                  />
                </div>
              </div>
            ) : suggestionContext ? (
              <OnboardingSuggestionField
                stepKey="icp"
                questionKey={ICP_QUESTION_KEYS[wizardIndex]}
                context={suggestionContext}
                value={painPoints}
                onChange={onPainPointsChange}
                rows={rowsForStep(wizardIndex)}
              />
            ) : (
              <div className="relative">
                <textarea
                  id="b3-pains"
                  rows={rowsForStep(wizardIndex)}
                  value={painPoints}
                  onChange={(e) => onPainPointsChange(e.target.value)}
                  className={cn(onbQuizInputCls(), 'min-h-[120px] resize-none', teamOnboardingTextareaAttachPad)}
                  placeholder={'1. …\n2. …\n3. …'}
                />
                <TeamOnboardingAttachInlineTextarea onClick={openDocPicker} />
                <OnboardingWordCount text={painPoints} />
              </div>
            )}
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
