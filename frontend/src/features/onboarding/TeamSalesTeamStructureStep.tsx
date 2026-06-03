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
import { OnboardingRecheckNote } from '@/features/onboarding/OnboardingRecheckNote';
import { onbWizardNextBtn, onbWizardPrevBtn, onbWizardQuestionTitle } from '@/app/onboarding/onboardingBlockTheme';

const WIZARD_STEPS = [
  { microLabel: 'Geography', title: 'Where do you sell?', hint: 'Regions, countries, or segments you focus on — not your ICP profile.' },
  { microLabel: 'Headcount', title: 'Approximate company headcount', hint: 'Total employees across the company (rough number is fine).' },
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
  structure: string;
  onStructureChange: (v: string) => void;
  /** Workspace size chosen at onboarding entry — shown for context, not re-asked. */
  workspaceTeamSizeLabel?: string;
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
    structure,
    onStructureChange,
    workspaceTeamSizeLabel,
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

  const payload = { geography, headcount, structure };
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
        {workspaceTeamSizeLabel ? (
          <p className="mt-2 text-[12px] text-[color:var(--t2)]">
            Workspace size: <span className="font-medium text-[color:var(--t1)]">{workspaceTeamSizeLabel}</span>
            <span className="text-[color:var(--t3)]"> · set at signup</span>
          </p>
        ) : null}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]">
        <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {!isReview && suggestionContext?.enrichment ? <OnboardingRecheckNote className="mb-4" /> : null}
          {!isReview && meta ? (
            <>
              <div className="mb-3 flex items-center justify-between gap-3">
                <OnboardingQuestionCounter
                  questionIndex={wizardIndex}
                  questionTotal={QUESTION_COUNT}
                  sectionHint="this section"
                />
                <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t1)]">
                  {meta.microLabel}
                </span>
              </div>
              <h2 className={onbWizardQuestionTitle}>{meta.title}</h2>
              <p className="mt-1.5 max-w-prose text-[13px] leading-relaxed text-[color:var(--t2)]">{meta.hint}</p>
              <div className="mt-4">
                {wizardIndex === 0 ? (
                  <OnboardingSuggestionField
                    stepKey="sales_team"
                    questionKey="geography"
                    context={suggestionContext}
                    value={geography}
                    onChange={onGeographyChange}
                    rows={2}
                    placeholder="e.g. US & Canada — mid-market commercial"
                    disabled={busy}
                  />
                ) : null}
                {wizardIndex === 1 ? (
                  <input
                    type="text"
                    value={headcount}
                    onChange={(e) => onHeadcountChange(e.target.value)}
                    placeholder="e.g. 120"
                    className={onbQuizInputCls(false)}
                  />
                ) : null}
                {wizardIndex === 2 ? (
                  <>
                    <OnboardingSuggestionField
                      stepKey="sales_team"
                      questionKey="team_structure"
                      context={suggestionContext}
                      value={structure}
                      onChange={onStructureChange}
                      rows={4}
                      placeholder="SDRs qualify inbound; AEs own mid-market West…"
                      disabled={busy}
                    />
                    <OnboardingWordCount text={structure} />
                  </>
                ) : null}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <TeamBlockReviewRow sectionLabel="Geography" questionTitle={WIZARD_STEPS[0].title} valueDisplay={geography.trim() || '—'} onEdit={() => setWizardIndex(0)} />
              <TeamBlockReviewRow sectionLabel="Headcount" questionTitle={WIZARD_STEPS[1].title} valueDisplay={headcount.trim() || '—'} onEdit={() => setWizardIndex(1)} />
              {workspaceTeamSizeLabel ? (
                <p className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/50 px-3 py-2.5 text-[12px] text-[color:var(--t2)]">
                  Workspace size: <span className="font-medium text-[color:var(--t1)]">{workspaceTeamSizeLabel}</span>
                  <span className="text-[color:var(--t3)]"> · from signup</span>
                </p>
              ) : null}
              <TeamBlockReviewRow sectionLabel="Structure" questionTitle={WIZARD_STEPS[2].title} valueDisplay={structure.trim() || '—'} onEdit={() => setWizardIndex(2)} />
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-[color:var(--line)] p-4 sm:p-5">
          {!isReview ? (
            <div className="flex justify-between gap-3">
              <button type="button" onClick={handleBack} disabled={busy || wizardIndex === 0} className={onbWizardPrevBtn}>
                <ArrowLeft className="h-4 w-4" /> Previous
              </button>
              <button type="button" onClick={handleForward} disabled={busy || !currentValid} className={onbWizardNextBtn}>
                {isLastQuestion ? 'Review' : 'Next'} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button type="button" onClick={handleForward} disabled={busy || !canSubmit} className={cn(onbWizardNextBtn, 'w-full')}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : reviewEditForwardLabel(returnToFinalReview, true, false)}
            </button>
          )}
          {!canSubmit && submitDisabledHint ? (
            <p className="mt-2 text-center text-[11px] text-[color:var(--t2)]">{submitDisabledHint}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
