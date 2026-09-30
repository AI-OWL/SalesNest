'use client';

import { cn } from '@/lib/utils';
import { OnboardingPageHeader } from '@/features/onboarding/onboardingStepChrome';
import { OnboardingDnaProgressPanel } from '@/features/onboarding/OnboardingDnaProgressPanel';
import { OnboardingDataPullingPanel } from '@/features/onboarding/OnboardingDataPullingPanel';
import { resolveDisplayDnaPct } from '@/features/onboarding/buildOnboardingDnaGapHints';
import { DNA_REVIEW_COMPLETENESS_THRESHOLD } from '@/features/onboarding/teamDnaReviewFields';
import type { RagGapReport } from '@/features/onboarding/rag/onboardingRagApi';
import type { RagIngestState } from '@/features/onboarding/rag/useOnboardingRagIngest';
import type { OnboardingDnaGapField } from '@/features/onboarding/buildOnboardingDnaGapHints';
import type { GapFillPhase } from '@/features/onboarding/submitOnboardingGapFill';

export type AnalysisPipelinePhase = 'extracting' | 'saving' | 'scoring' | null;

type Props = {
  ragState: RagIngestState;
  setupComplete: boolean;
  setupError: string | null;
  pipelinePhase?: AnalysisPipelinePhase;
  dnaPct?: number;
  gapReport?: RagGapReport | null;
  dnaReady?: boolean;
  onRetry?: () => void;
  onContinue?: () => void;
  onAddMoreInfo?: () => void;
  canProceed?: boolean;
  onGapSubmit?: (field: OnboardingDnaGapField, payload: { text: string; files: File[] }) => Promise<void>;
  gapBusyFieldId?: string | null;
  gapFillPhase?: GapFillPhase | null;
  gapFillHasFiles?: boolean;
  resolvedGapFieldIds?: Set<string>;
};

export function TeamOnboardingAnalysisStep({
  ragState,
  setupComplete,
  setupError,
  pipelinePhase = null,
  dnaPct: dnaPctProp,
  gapReport: gapReportProp,
  onRetry,
  onContinue,
  onAddMoreInfo,
  canProceed = false,
  onGapSubmit,
  gapBusyFieldId = null,
  gapFillPhase = null,
  gapFillHasFiles = false,
  resolvedGapFieldIds,
}: Props) {
  const gapReport = gapReportProp ?? ragState.gapReport;
  const dnaPct = resolveDisplayDnaPct({
    propPct: typeof dnaPctProp === 'number' && dnaPctProp > 0 ? dnaPctProp : undefined,
    gapReport,
  });

  const analyzing = !setupComplete && !setupError;
  const failed = Boolean(setupError) || ragState.status === 'failed';
  const ready = setupComplete && dnaPct >= DNA_REVIEW_COMPLETENESS_THRESHOLD;

  const activePipelinePhase: AnalysisPipelinePhase =
    pipelinePhase ?? (analyzing ? 'extracting' : null);

  const phaseTitle = analyzing
    ? 'Analyzing your documents'
    : activePipelinePhase === 'saving'
      ? 'Structuring your Company Information'
      : activePipelinePhase === 'scoring'
        ? 'Scoring your profile'
        : setupComplete
          ? ready
            ? "You're ready to review"
            : 'Almost there — add what\'s missing'
          : 'A little more context needed';

  const phaseDescription = analyzing
    ? undefined
    : setupComplete
      ? ready
        ? `Company Information is at ${DNA_REVIEW_COMPLETENESS_THRESHOLD}%+. Continue to review, or add optional details below.`
        : `You're at ${dnaPct}%. Fill what's missing below to reach ${DNA_REVIEW_COMPLETENESS_THRESHOLD}%.`
      : `You're at ${dnaPct}%. Add the missing details below.`;

  return (
    <div className={cn('mx-auto flex w-full max-w-4xl flex-col gap-4 sm:gap-5')}>
      <OnboardingPageHeader compact title={phaseTitle} description={phaseDescription} />

      <OnboardingDnaProgressPanel
        dnaPct={dnaPct}
        gapReport={gapReport}
        analyzing={analyzing}
        pipelinePhase={activePipelinePhase}
        extractionProgress={ragState.progress}
        fieldsExtracted={ragState.filledCount}
        setupError={setupError}
        failed={failed}
        onRetry={onRetry}
        onAddMoreInfo={onAddMoreInfo}
        onContinue={onContinue}
        canProceed={canProceed && setupComplete}
        onGapSubmit={onGapSubmit}
        gapBusyFieldId={gapBusyFieldId}
        gapFillPhase={gapFillPhase}
        gapFillHasFiles={gapFillHasFiles}
        resolvedGapFieldIds={resolvedGapFieldIds}
      />

      {analyzing ? (
        <OnboardingDataPullingPanel
          pipelinePhase={activePipelinePhase}
          extractionProgress={ragState.progress}
          ragFields={ragState.fields}
        />
      ) : null}
    </div>
  );
}
