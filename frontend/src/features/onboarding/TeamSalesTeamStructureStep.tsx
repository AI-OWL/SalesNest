'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbQuizInputCls } from '@/app/onboarding/onboardingBlockTheme';
import { OnboardingSuggestionField } from '@/features/onboarding/OnboardingSuggestionField';
import type { OnboardingSuggestionContext } from '@/features/onboarding/fetchOnboardingStepSuggestions';
import { reviewEditBackLabel, reviewEditForwardLabel } from '@/features/onboarding/teamOnboardingReviewEditNav';
import { answerHasRealContent } from '@/features/onboarding/onbAnswerGuards';
import { OnboardingWordCount } from '@/features/onboarding/OnboardingWordCount';
import { onbWizardNextBtn, onbWizardPrevBtn, onbWizardQuestionTitle } from '@/app/onboarding/onboardingBlockTheme';

export interface TeamSalesTeamStructureStepProps {
  geography: string;
  onGeographyChange: (v: string) => void;
  headcount: string;
  onHeadcountChange: (v: string) => void;
  structure: string;
  onStructureChange: (v: string) => void;
  /** Workspace size chosen at onboarding entry , shown for context, not re-asked. */
  workspaceTeamSizeLabel?: string;
  suggestionContext: OnboardingSuggestionContext;
  onBack: () => void;
  onContinue: () => void;
  busy: boolean;
  canSubmit: boolean;
  submitDisabledHint?: string | null;
  /** Accepted for parent compatibility; questions are bundled onto one slide. */
  controlledWizardIndex?: number;
  onWizardIndexChange?: (index: number) => void;
  returnToFinalReview?: boolean;
}

function allAnswersValid(p: { geography: string; headcount: string; structure: string }) {
  return (
    p.geography.trim().length >= 2 &&
    p.headcount.trim().length >= 1 &&
    answerHasRealContent(p.structure, 20)
  );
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
    returnToFinalReview,
  } = props;

  const [attempted, setAttempted] = useState(false);

  const allValid = allAnswersValid({ geography, headcount, structure });
  const canContinue = returnToFinalReview ? allValid : allValid && canSubmit;

  const blockingHint =
    geography.trim().length < 2
      ? 'Add the regions or markets you sell to.'
      : headcount.trim().length < 1
        ? 'Enter your approximate company headcount.'
        : !answerHasRealContent(structure, 20)
          ? 'Add a sentence or two on how your sales team is structured.'
          : !canSubmit
            ? submitDisabledHint ?? 'Finish the remaining fields to continue.'
            : null;

  const handleForward = () => {
    if (busy) return;
    if (!canContinue) {
      setAttempted(true);
      return;
    }
    void onContinue();
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden px-4 sm:px-6">
      <div className="w-full shrink-0 pb-6">
        <button type="button" className="mb-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t2)]" onClick={onBack} disabled={busy}>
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
        <div className="sn-scrollbar-none min-h-0 flex-1 space-y-7 overflow-y-auto p-4 sm:p-5">
          {/* Geography */}
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t1)]">Geography</span>
            <h2 className={cn(onbWizardQuestionTitle, 'mt-1')}>Where do you sell?</h2>
            <p className="mt-1.5 max-w-prose text-[13px] leading-relaxed text-[color:var(--t2)]">
              Regions, countries, or segments you focus on , not your ICP profile.
            </p>
            <div className="mt-3">
              <OnboardingSuggestionField
                stepKey="sales_team"
                questionKey="geography"
                context={suggestionContext}
                value={geography}
                onChange={onGeographyChange}
                rows={2}
                placeholder="e.g. US & Canada , mid-market commercial"
                disabled={busy}
              />
            </div>
          </div>

          {/* Headcount */}
          <div className="border-t border-[color:var(--line)] pt-6">
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t1)]">Headcount</span>
            <h2 className={cn(onbWizardQuestionTitle, 'mt-1')}>Approximate company headcount</h2>
            <p className="mt-1.5 max-w-prose text-[13px] leading-relaxed text-[color:var(--t2)]">
              Total employees across the company (rough number is fine).
            </p>
            <div className="mt-3">
              <input
                type="text"
                value={headcount}
                onChange={(e) => onHeadcountChange(e.target.value)}
                placeholder="e.g. 120"
                className={onbQuizInputCls(false)}
              />
            </div>
          </div>

          {/* Structure */}
          <div className="border-t border-[color:var(--line)] pt-6">
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t1)]">Structure</span>
            <h2 className={cn(onbWizardQuestionTitle, 'mt-1')}>How is your sales team structured?</h2>
            <p className="mt-1.5 max-w-prose text-[13px] leading-relaxed text-[color:var(--t2)]">
              Roles, territories, SDR/AE split, managers , one short paragraph.
            </p>
            <div className="mt-3">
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
            </div>
          </div>
        </div>

        <div className="shrink-0 border-t border-[color:var(--line)] p-4 sm:p-5">
          <div className="flex justify-between gap-3">
            <button type="button" onClick={onBack} disabled={busy} className={onbWizardPrevBtn}>
              <ArrowLeft className="h-4 w-4" /> Previous
            </button>
            <button type="button" onClick={handleForward} disabled={busy} className={onbWizardNextBtn}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  {reviewEditForwardLabel(returnToFinalReview, true, false)} <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
          {attempted && blockingHint ? (
            <p className="mt-2 text-center text-[11px] font-medium text-[color:var(--r,#ef4444)]">{blockingHint}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
