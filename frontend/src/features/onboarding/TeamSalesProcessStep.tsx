'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbQuizInputCls } from '@/app/onboarding/onboardingBlockTheme';
import { HOW_YOU_SELL_OPTIONS } from '@/features/onboarding/companyDnaEnrichment';
import { TeamBlockReviewRow } from '@/features/onboarding/teamBlockReview';
import { OnboardingSuggestionField } from '@/features/onboarding/OnboardingSuggestionField';
import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import { reviewEditBackLabel, reviewEditForwardLabel } from '@/features/onboarding/teamOnboardingReviewEditNav';
import { OnboardingWordCount } from '@/features/onboarding/OnboardingWordCount';
import { OnboardingQuestionCounter } from '@/features/onboarding/onboardingWizardChrome';
import {
  onbChoiceChip,
  onbChoiceChipActive,
  onbChoiceChipInactive,
  onbWizardNextBtn,
  onbWizardPrevBtn,
  onbWizardQuestionTitle,
} from '@/app/onboarding/onboardingBlockTheme';

const WIZARD_STEPS = [
  { title: 'How does your team sell?', hint: 'Primary motion , outbound, inbound, field, channel, etc.' },
  {
    title: 'Scripts, talk tracks & closing techniques',
    hint: 'Optional , specific scripts or closing approaches you want reps to practice.',
  },
] as const;

const QUESTION_COUNT = WIZARD_STEPS.length;
const REVIEW_INDEX = QUESTION_COUNT;

/** Plain-language reason a question is not yet complete (shown when the user taps a blocked Next). */
function processBlockHint(idx: number): string {
  if (idx === 0) return 'Pick how your team sells (choose an option above).';
  return 'Complete this question to continue.';
}

function isValid(idx: number, p: { motion: string; scripts: string }) {
  switch (idx) {
    case 0:
      return p.motion.trim().length >= 2;
    case 1:
      return true;
    default:
      return false;
  }
}

export interface TeamSalesProcessStepProps {
  salesMotion: string;
  onSalesMotionChange: (v: string) => void;
  acvRange: string;
  onAcvRangeChange: (v: string) => void;
  salesCycle: string;
  onSalesCycleChange: (v: string) => void;
  scriptsClosing: string;
  onScriptsClosingChange: (v: string) => void;
  suggestionContext: OnboardingSuggestionContext;
  onBack: () => void;
  onContinue: () => void;
  busy: boolean;
  canSubmit: boolean;
  submitDisabledHint?: string | null;
  controlledWizardIndex?: number;
  onWizardIndexChange?: (index: number) => void;
  returnToFinalReview?: boolean;
}

export function TeamSalesProcessStep(props: TeamSalesProcessStepProps) {
  const {
    salesMotion,
    onSalesMotionChange,
    scriptsClosing,
    onScriptsClosingChange,
    suggestionContext,
    onBack,
    onContinue,
    busy,
    canSubmit,
    submitDisabledHint,
    controlledWizardIndex,
    onWizardIndexChange,
    returnToFinalReview,
  } = props;

  const [internalWizard, setInternalWizard] = useState(0);
  const wizardIndex = controlledWizardIndex ?? internalWizard;
  const setWizardIndex = (n: number) => {
    const next = Math.max(0, Math.min(REVIEW_INDEX, n));
    if (controlledWizardIndex === undefined) setInternalWizard(next);
    onWizardIndexChange?.(next);
  };
  const [maxReached, setMaxReached] = useState(0);
  useEffect(() => setMaxReached((m) => Math.max(m, wizardIndex)), [wizardIndex]);

  const [attempted, setAttempted] = useState(false);
  useEffect(() => { setAttempted(false); }, [wizardIndex]);

  const payload = { motion: salesMotion, scripts: scriptsClosing };
  const isReview = wizardIndex === REVIEW_INDEX;
  const isLastQuestion = wizardIndex === QUESTION_COUNT - 1;
  const currentValid = !isReview ? isValid(wizardIndex, payload) : true;

  /** Why the Next/Continue action is blocked right now (null = good to go). */
  const blockedReason = busy
    ? null
    : returnToFinalReview
      ? currentValid
        ? null
        : processBlockHint(wizardIndex)
      : isReview
        ? canSubmit
          ? null
          : submitDisabledHint ?? 'Complete the earlier questions to continue.'
        : !currentValid
          ? processBlockHint(wizardIndex)
          : null;

  const handleBack = () => {
    if (returnToFinalReview) {
      onBack();
      return;
    }
    if (isReview) setWizardIndex(QUESTION_COUNT - 1);
    else if (wizardIndex > 0) setWizardIndex(wizardIndex - 1);
    else onBack();
  };

  const handleForward = () => {
    if (busy) return;
    if (blockedReason) {
      setAttempted(true);
      return;
    }
    if (returnToFinalReview || isReview) {
      void onContinue();
      return;
    }
    if (wizardIndex < QUESTION_COUNT - 1) setWizardIndex(wizardIndex + 1);
    else setWizardIndex(REVIEW_INDEX);
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden px-4 sm:px-6">
      <div className="w-full shrink-0 pb-6">
        <button type="button" className="mb-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t2)]" onClick={handleBack} disabled={busy}>
          <ArrowLeft className="h-3.5 w-3.5" /> {reviewEditBackLabel(returnToFinalReview)}
        </button>
        <h1 className="mt-1.5 text-[13px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t1)]">Sales process</h1>
        <p className="mt-3 text-[13px] text-[color:var(--t2)]">
          How your team sells and closes , deal size and cycle are captured in Products &amp; services.
        </p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]">
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {!isReview ? (
            <>
              <OnboardingQuestionCounter
                questionIndex={wizardIndex}
                questionTotal={QUESTION_COUNT}
                sectionHint="this section"
              />
              <h2 className={cn(onbWizardQuestionTitle, 'mt-3')}>{WIZARD_STEPS[wizardIndex].title}</h2>
              <p className="mt-1.5 max-w-prose text-[13px] leading-relaxed text-[color:var(--t2)]">
                {WIZARD_STEPS[wizardIndex].hint}
              </p>
              <div className="mt-4">
                {wizardIndex === 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {HOW_YOU_SELL_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onSalesMotionChange(opt)}
                        className={cn(
                          onbChoiceChip,
                          salesMotion === opt ? onbChoiceChipActive : onbChoiceChipInactive,
                        )}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                ) : null}
                {wizardIndex === 1 ? (
                  <>
                    <OnboardingSuggestionField
                      stepKey="sales_process"
                      questionKey="scripts_and_closing"
                      context={suggestionContext}
                      value={scriptsClosing}
                      onChange={onScriptsClosingChange}
                      rows={5}
                    />
                    <OnboardingWordCount text={scriptsClosing} />
                  </>
                ) : null}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <TeamBlockReviewRow sectionLabel="Motion" valueDisplay={salesMotion} onEdit={() => setWizardIndex(0)} />
              <TeamBlockReviewRow sectionLabel="Scripts" valueDisplay={scriptsClosing || '·'} onEdit={() => setWizardIndex(1)} />
            </div>
          )}
        </div>
        <div className="shrink-0 border-t border-[color:var(--line)] px-4 py-3 sm:px-5">
          {attempted && blockedReason ? (
            <p className="mb-2 text-[11px] font-medium leading-snug text-[color:var(--r,#ef4444)]" role="alert">
              {blockedReason}
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <button type="button" className={onbWizardPrevBtn} disabled={busy} onClick={handleBack}>
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
              Previous
            </button>
            <button
              type="button"
              className={onbWizardNextBtn}
              disabled={busy}
              onClick={handleForward}
            >
              {busy && isReview ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> : null}
              {reviewEditForwardLabel(returnToFinalReview, isReview, isLastQuestion)}
              {!busy ? <ArrowRight className="h-4 w-4 shrink-0" aria-hidden /> : null}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
