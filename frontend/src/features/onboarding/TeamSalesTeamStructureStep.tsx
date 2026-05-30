'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbQuizInputCls } from '@/app/onboarding/onboardingBlockTheme';
import { TeamBlockReviewRow } from '@/features/onboarding/teamBlockReview';
import { OnboardingSuggestionField } from '@/features/onboarding/OnboardingSuggestionField';
import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import { reviewEditBackLabel, reviewEditForwardLabel } from '@/features/onboarding/teamOnboardingReviewEditNav';
import { answerHasRealContent } from '@/features/onboarding/onbAnswerGuards';
import { OnboardingWordCount } from '@/features/onboarding/OnboardingWordCount';
import { OnboardingQuestionCounter } from '@/features/onboarding/onboardingWizardChrome';
import { onbWizardNextBtn, onbWizardPrevBtn } from '@/app/onboarding/onboardingBlockTheme';

const WIZARD_STEPS = [
  { microLabel: 'Geography', title: 'Where do you sell?', hint: 'Regions, countries, or segments you focus on.' },
  { microLabel: 'Headcount', title: 'Approximate company headcount', hint: 'Rough number is fine.' },
  { microLabel: 'Sales team size', title: 'How many reps are you onboarding?', hint: 'The team size for this Hatch workspace.' },
  {
    microLabel: 'Structure',
    title: 'How is your sales team structured?',
    hint: 'Roles, territories, SDR/AE split, managers — one short paragraph.',
  },
] as const;

const QUESTION_COUNT = WIZARD_STEPS.length;
const REVIEW_INDEX = QUESTION_COUNT;

function isValid(idx: number, p: Record<string, string>) {
  switch (idx) {
    case 0:
      return p.geography.trim().length >= 2;
    case 1:
      return p.headcount.trim().length >= 1;
    case 2:
      return p.teamSize.trim().length >= 1;
    case 3:
      return answerHasRealContent(p.structure, 20);
    default:
      return false;
  }
}

export interface TeamSalesTeamStructureStepProps {
  geography: string;
  onGeographyChange: (v: string) => void;
  headcount: string;
  onHeadcountChange: (v: string) => void;
  teamSize: string;
  onTeamSizeChange: (v: string) => void;
  structure: string;
  onStructureChange: (v: string) => void;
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

export function TeamSalesTeamStructureStep(props: TeamSalesTeamStructureStepProps) {
  const {
    geography,
    onGeographyChange,
    headcount,
    onHeadcountChange,
    teamSize,
    onTeamSizeChange,
    structure,
    onStructureChange,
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
  const wizControlled = controlledWizardIndex !== undefined;
  const wizardIndex = wizControlled ? controlledWizardIndex : internalWizard;
  const setWizardIndex = (n: number) => {
    const next = Math.max(0, Math.min(REVIEW_INDEX, n));
    if (!wizControlled) setInternalWizard(next);
    onWizardIndexChange?.(next);
  };
  const [maxReached, setMaxReached] = useState(0);
  useEffect(() => setMaxReached((m) => Math.max(m, wizardIndex)), [wizardIndex]);

  const payload = { geography, headcount, teamSize, structure };
  const isReview = wizardIndex === REVIEW_INDEX;
  const isLastQuestion = wizardIndex === QUESTION_COUNT - 1;
  const currentValid = !isReview ? isValid(wizardIndex, payload) : true;
  const meta = !isReview ? WIZARD_STEPS[wizardIndex] : null;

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
    if (returnToFinalReview) {
      if (!currentValid || busy) return;
      void onContinue();
      return;
    }
    if (isReview) void onContinue();
    else if (wizardIndex < QUESTION_COUNT - 1) setWizardIndex(wizardIndex + 1);
    else setWizardIndex(REVIEW_INDEX);
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden px-4 sm:px-6">
      <div className="w-full shrink-0 pb-6">
        <button type="button" className="mb-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t2)]" onClick={handleBack} disabled={busy}>
          <ArrowLeft className="h-3.5 w-3.5" /> {reviewEditBackLabel(returnToFinalReview)}
        </button>
        <h1 className="mt-1.5 text-[13px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t1)]">Sales team structure</h1>
        <p className="mt-3 text-[13px] text-[color:var(--t2)]">Who is on the team and how you are organized — used to tune scenarios and coaching.</p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]">
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {!isReview && meta ? (
            <>
              <OnboardingQuestionCounter
                questionIndex={wizardIndex}
                questionTotal={QUESTION_COUNT}
                sectionHint="this section"
              />
              <h2 className="mt-3 text-[1.25rem] font-semibold text-[color:var(--t1)]">{meta.title}</h2>
              <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">{meta.hint}</p>
              <div className="mt-4">
                {wizardIndex === 0 ? (
                  <OnboardingSuggestionField stepKey="sales_team" questionKey="geography" context={suggestionContext} value={geography} onChange={onGeographyChange} rows={3} />
                ) : null}
                {wizardIndex === 1 ? (
                  <input className={onbQuizInputCls()} inputMode="numeric" value={headcount} onChange={(e) => onHeadcountChange(e.target.value.replace(/\D/g, ''))} placeholder="e.g. 120" />
                ) : null}
                {wizardIndex === 2 ? (
                  <input className={onbQuizInputCls()} inputMode="numeric" value={teamSize} onChange={(e) => onTeamSizeChange(e.target.value.replace(/\D/g, ''))} placeholder="e.g. 8" />
                ) : null}
                {wizardIndex === 3 ? (
                  <>
                    <OnboardingSuggestionField stepKey="sales_team" questionKey="team_structure" context={suggestionContext} value={structure} onChange={onStructureChange} rows={5} />
                    <OnboardingWordCount text={structure} />
                  </>
                ) : null}
                {wizardIndex === 0 ? <OnboardingWordCount text={geography} /> : null}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <TeamBlockReviewRow sectionLabel="Geography" valueDisplay={geography} onEdit={() => setWizardIndex(0)} />
              <TeamBlockReviewRow sectionLabel="Headcount" valueDisplay={headcount} onEdit={() => setWizardIndex(1)} />
              <TeamBlockReviewRow sectionLabel="Sales team" valueDisplay={teamSize} onEdit={() => setWizardIndex(2)} />
              <TeamBlockReviewRow sectionLabel="Structure" valueDisplay={structure} onEdit={() => setWizardIndex(3)} />
            </div>
          )}
        </div>
        <div className="shrink-0 border-t border-[color:var(--line)] px-4 py-3 sm:px-5">
          {submitDisabledHint && isReview ? (
            <p className="mb-2 text-[11px] text-[color:var(--r)]">{submitDisabledHint}</p>
          ) : null}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              className={onbWizardPrevBtn}
              disabled={busy || (!returnToFinalReview && wizardIndex === 0 && !isReview)}
              onClick={handleBack}
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
              Previous
            </button>
            <button
              type="button"
              className={onbWizardNextBtn}
              disabled={
                busy ||
                (returnToFinalReview
                  ? !currentValid
                  : isReview
                    ? !canSubmit
                    : !isValid(wizardIndex, payload))
              }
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
