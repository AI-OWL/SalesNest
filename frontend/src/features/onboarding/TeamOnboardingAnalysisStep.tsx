'use client';

import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { onbCardShell, onbStepPrimaryBtn } from '@/app/onboarding/onboardingBlockTheme';
import {
  OnboardingCardFooter,
  OnboardingPageHeader,
} from '@/features/onboarding/onboardingStepChrome';
import { OnboardingDnaProgressPanel } from '@/features/onboarding/OnboardingDnaProgressPanel';
import { dnaPctFromGapReport } from '@/features/onboarding/buildOnboardingDnaGapHints';
import { DNA_REVIEW_COMPLETENESS_THRESHOLD } from '@/features/onboarding/teamDnaReviewFields';
import type { RagGapReport } from '@/features/onboarding/rag/onboardingRagApi';
import type { RagIngestState } from '@/features/onboarding/rag/useOnboardingRagIngest';

type Props = {
  ragState: RagIngestState;
  setupComplete: boolean;
  setupError: string | null;
  dnaPct?: number;
  gapReport?: RagGapReport | null;
  dnaReady?: boolean;
  onRetry?: () => void;
  onContinue?: () => void;
  onAddMoreInfo?: () => void;
  /** Analysis finished and DNA >= threshold — user may open review. */
  canProceed?: boolean;
};

export function TeamOnboardingAnalysisStep({
  ragState,
  setupComplete,
  setupError,
  dnaPct: dnaPctProp,
  gapReport: gapReportProp,
  dnaReady = false,
  onRetry,
  onContinue,
  onAddMoreInfo,
  canProceed = false,
}: Props) {
  const gapReport = gapReportProp ?? ragState.gapReport;
  const dnaPct =
    typeof dnaPctProp === 'number' && dnaPctProp > 0
      ? dnaPctProp
      : dnaPctFromGapReport(gapReport);
  const analyzing =
    !setupComplete ||
    (ragState.status !== 'idle' &&
      ragState.status !== 'completed' &&
      ragState.status !== 'failed');
  const failed = ragState.status === 'failed' || Boolean(setupError);
  const belowThreshold = setupComplete && !analyzing && !failed && dnaPct < DNA_REVIEW_COMPLETENESS_THRESHOLD;

  const progressLabel = !setupComplete
    ? 'Uploading and extracting your documents…'
    : analyzing
      ? ragState.status === 'extracting'
        ? 'Extracting text from documents…'
        : ragState.status === 'indexing'
          ? 'Building search index…'
          : ragState.status === 'extracting_fields'
            ? 'Pulling Company DNA fields with AI…'
            : 'Scoring Company DNA completeness…'
      : failed
        ? 'Analysis failed'
        : belowThreshold
          ? 'More information needed'
          : 'Analysis complete';

  return (
    <div className={cn('mx-auto flex w-full max-w-4xl flex-col gap-5')}>
      <OnboardingPageHeader
        compact
        title="Analyzing your documents"
        description="We extract company, product, ICP, objections, and process details, then score your Company DNA profile."
      />

      <OnboardingDnaProgressPanel
        dnaPct={dnaPct}
        gapReport={gapReport}
        analyzing={analyzing}
      />

      <div className={cn(onbCardShell, 'flex flex-col overflow-hidden rounded-2xl')}>
        <div className="px-5 py-6 sm:px-8 sm:py-7">
          <div className="flex items-center gap-3">
            {analyzing ? (
              <Loader2 className="h-5 w-5 animate-spin text-[color:var(--onb-blue)]" aria-hidden />
            ) : failed ? (
              <RefreshCw className="h-5 w-5 text-[hsl(var(--destructive))]" aria-hidden />
            ) : null}
            <div>
              <p className="text-[15px] font-medium text-[color:var(--t1)]">{progressLabel}</p>
              {analyzing && ragState.progress > 0 ? (
                <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                  {Math.round(ragState.progress * 100)}% · {ragState.filledCount} fields extracted
                </p>
              ) : null}
              {setupError ? (
                <p className="mt-1 text-[13px] text-[hsl(var(--destructive))]" role="alert">
                  {setupError}
                </p>
              ) : null}
              {ragState.error ? (
                <p className="mt-1 text-[13px] text-[hsl(var(--destructive))]" role="alert">
                  {ragState.error}
                </p>
              ) : null}
              {belowThreshold ? (
                <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">
                  Your Company DNA is {dnaPct}% — {DNA_REVIEW_COMPLETENESS_THRESHOLD}% is required before
                  review. Add the missing items above via document upload or text notes.
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {(canProceed || belowThreshold || failed) && (onContinue || onAddMoreInfo) ? (
          <OnboardingCardFooter>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
                {canProceed
                  ? 'Review the populated template, accept the legal terms, then enter your workspace.'
                  : belowThreshold
                    ? 'Upload or type the missing information, then continue analysis again.'
                    : 'Something went wrong — retry or go back to adjust your uploads.'}
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                {failed && onRetry ? (
                  <Button type="button" variant="outline" size="lg" className="rounded-xl" onClick={onRetry}>
                    Retry
                  </Button>
                ) : null}
                {belowThreshold && onAddMoreInfo ? (
                  <Button
                    type="button"
                    size="lg"
                    onClick={onAddMoreInfo}
                    className={cn(onbStepPrimaryBtn, 'rounded-xl')}
                  >
                    Add missing information
                  </Button>
                ) : null}
                {canProceed && onContinue ? (
                  <Button
                    type="button"
                    size="lg"
                    onClick={onContinue}
                    className={cn(onbStepPrimaryBtn, 'rounded-xl')}
                  >
                    Review extracted template
                  </Button>
                ) : null}
              </div>
            </div>
          </OnboardingCardFooter>
        ) : null}
      </div>
    </div>
  );
}
