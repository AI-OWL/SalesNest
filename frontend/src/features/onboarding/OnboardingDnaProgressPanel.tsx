'use client';

import { CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { onbCardShell, onbStepPrimaryBtn, onbStepSecondaryBtn } from '@/app/onboarding/onboardingBlockTheme';
import { OnboardingCardFooter } from '@/features/onboarding/onboardingStepChrome';
import { OnboardingInteractiveGapList } from '@/features/onboarding/OnboardingInteractiveGapList';
import { OnboardingMissingFieldsList } from '@/features/onboarding/OnboardingMissingFieldsList';
import type { OnboardingDnaGapField } from '@/features/onboarding/buildOnboardingDnaGapHints';
import {
  buildOnboardingDnaEnhancementFields,
  buildOnboardingDnaGapFields,
  resolveDisplayDnaPct,
} from '@/features/onboarding/buildOnboardingDnaGapHints';
import { normalizeRagProgress } from '@/features/onboarding/normalizeRagProgress';
import type { RagGapReport } from '@/features/onboarding/rag/onboardingRagApi';
import type { AnalysisPipelinePhase } from '@/features/onboarding/TeamOnboardingAnalysisStep';
import { DNA_REVIEW_COMPLETENESS_THRESHOLD } from '@/features/onboarding/teamDnaReviewFields';
import type { GapFillPhase } from '@/features/onboarding/submitOnboardingGapFill';

type Props = {
  dnaPct: number;
  gapReport?: RagGapReport | null;
  analyzing?: boolean;
  pipelinePhase?: AnalysisPipelinePhase;
  extractionProgress?: number;
  fieldsExtracted?: number;
  setupError?: string | null;
  failed?: boolean;
  onRetry?: () => void;
  onAddMoreInfo?: () => void;
  onContinue?: () => void;
  canProceed?: boolean;
  onGapSubmit?: (field: OnboardingDnaGapField, payload: { text: string; files: File[] }) => Promise<void>;
  gapBusyFieldId?: string | null;
  gapFillPhase?: GapFillPhase | null;
  gapFillHasFiles?: boolean;
  resolvedGapFieldIds?: Set<string>;
  className?: string;
};

export function OnboardingDnaProgressPanel({
  dnaPct: dnaPctProp,
  gapReport,
  analyzing = false,
  pipelinePhase = null,
  extractionProgress = 0,
  fieldsExtracted = 0,
  setupError,
  failed = false,
  onRetry,
  onAddMoreInfo,
  onContinue,
  canProceed = false,
  onGapSubmit,
  gapBusyFieldId = null,
  gapFillPhase = null,
  gapFillHasFiles = false,
  resolvedGapFieldIds,
  className,
}: Props) {
  const dnaPct = resolveDisplayDnaPct({ propPct: dnaPctProp, gapReport });
  const ready = !analyzing && dnaPct >= DNA_REVIEW_COMPLETENESS_THRESHOLD;
  const belowThreshold = !analyzing && !failed && dnaPct < DNA_REVIEW_COMPLETENESS_THRESHOLD;
  const gapFields = analyzing
    ? []
    : buildOnboardingDnaGapFields(gapReport, dnaPct, resolvedGapFieldIds);
  const enhancementFields =
    analyzing || !ready
      ? []
      : buildOnboardingDnaEnhancementFields(gapReport, dnaPct, resolvedGapFieldIds);
  const extractionPct = normalizeRagProgress(extractionProgress);
  const displayPct = analyzing
    ? pipelinePhase === 'scoring'
      ? 100
      : pipelinePhase === 'saving'
        ? 92
        : extractionPct
    : dnaPct;
  const statusLine = analyzing
    ? pipelinePhase === 'saving'
      ? 'Structuring your profile'
      : pipelinePhase === 'scoring'
        ? 'Scoring completeness'
        : 'Reading your documents'
    : ready
      ? 'Ready for review'
      : `${dnaPct}% complete`;
  const detailLine = null;

  return (
    <div className={cn(onbCardShell, 'overflow-hidden rounded-2xl border-[color:var(--line2)] bg-[color:var(--s1)] shadow-none', className)}>
      <div className="space-y-5 px-5 py-6 sm:px-7 sm:py-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
              {analyzing ? 'Setup progress' : 'Company Information'}
            </p>
            <p className="text-sn-base font-medium text-[color:var(--t1)]">{statusLine}</p>
            {detailLine ? (
              <p className="text-sn-sm text-[color:var(--t2)]">{detailLine}</p>
            ) : null}
          </div>
          <div className="shrink-0 text-right">
            {analyzing && displayPct === 0 ? (
              <Loader2 className="ml-auto h-7 w-7 animate-spin text-[color:var(--onb-blue)]" aria-hidden />
            ) : (
              <p className="text-3xl font-semibold tabular-nums leading-none text-[color:var(--t1)]">
                {displayPct}%
              </p>
            )}
            <p className="mt-1 text-sn-xs text-[color:var(--t2)]">
              {analyzing
                ? pipelinePhase === 'scoring'
                  ? 'Scoring'
                  : pipelinePhase === 'saving'
                    ? 'Structuring'
                    : 'Extracting'
                : `Target ${DNA_REVIEW_COMPLETENESS_THRESHOLD}%`}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="relative h-2.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-700 ease-out',
                ready ? 'bg-emerald-500' : 'bg-[color:var(--onb-blue)]',
                analyzing && displayPct === 0 && 'w-[30%] animate-pulse',
                analyzing && pipelinePhase === 'saving' && 'w-[92%] animate-pulse',
              )}
              style={
                analyzing && displayPct === 0
                  ? undefined
                  : { width: `${Math.max(analyzing ? 6 : 0, displayPct)}%` }
              }
            />
            {!analyzing ? (
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-amber-500/80"
                style={{ left: `${DNA_REVIEW_COMPLETENESS_THRESHOLD}%` }}
                aria-hidden
              />
            ) : null}
          </div>
          {!analyzing ? (
            <div className="flex justify-between text-sn-xs text-[color:var(--t3)]">
              <span>0%</span>
              <span>{DNA_REVIEW_COMPLETENESS_THRESHOLD}%</span>
              <span>100%</span>
            </div>
          ) : null}
        </div>

        {/* Errors — always visible when setup fails */}
        {setupError || (failed && !analyzing) ? (
          <p className="rounded-xl border border-[hsl(var(--destructive)/0.25)] bg-[hsl(var(--destructive)/0.06)] px-4 py-3 text-sn-sm text-[hsl(var(--destructive))]" role="alert">
            {setupError ?? 'Document analysis failed. Try again or upload a different file.'}
          </p>
        ) : null}

        {/* Ready */}
        {!analyzing && ready ? (
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-3.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" aria-hidden />
            <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Your profile has enough context to continue. Review what we extracted, make any edits, accept the
              terms, then enter your workspace.
              {enhancementFields.length > 0 ? (
                <>
                  {' '}
                  You can also add optional details below — or finish them later on your Company Information page.
                </>
              ) : null}
            </p>
          </div>
        ) : null}

        {/* Required gaps — below 80% */}
        {!analyzing && belowThreshold && gapFields.length > 0 ? (
          <div className="space-y-3 border-t border-[color:var(--line2)] pt-5">
            <p className="text-sn-base font-medium text-[color:var(--t1)]">What&apos;s still missing</p>
            {onGapSubmit ? (
              <OnboardingInteractiveGapList
                fields={gapFields.slice(0, 8)}
                busyFieldId={gapBusyFieldId}
                gapFillPhase={gapFillPhase}
                gapFillHasFiles={gapFillHasFiles}
                onSubmit={onGapSubmit}
              />
            ) : (
              <OnboardingMissingFieldsList fields={gapFields.slice(0, 8)} />
            )}
            {gapFields.length > 8 ? (
              <p className="text-sn-xs text-[color:var(--t3)]">
                + {gapFields.length - 8} more after you fill the items above
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Optional enhancements — at 80%+ */}
        {!analyzing && ready && enhancementFields.length > 0 ? (
          <div className="space-y-3 border-t border-[color:var(--line2)] pt-5">
            <div className="space-y-1">
              <p className="text-sn-base font-medium text-[color:var(--t1)]">
                Strengthen your DNA <span className="font-normal text-[color:var(--t3)]">(optional)</span>
              </p>
              <p className="text-sn-xs leading-relaxed text-[color:var(--t2)]">
                Add more context for sharper courses. Skip anytime — unanswered items stay on your Company Information
                page for later.
              </p>
            </div>
            {onGapSubmit ? (
              <OnboardingInteractiveGapList
                fields={enhancementFields}
                optional
                busyFieldId={gapBusyFieldId}
                gapFillPhase={gapFillPhase}
                gapFillHasFiles={gapFillHasFiles}
                onSubmit={onGapSubmit}
              />
            ) : (
              <OnboardingMissingFieldsList fields={enhancementFields} />
            )}
          </div>
        ) : null}
      </div>

      {/* Actions */}
      {!analyzing && (canProceed || belowThreshold || failed) && (onContinue || onAddMoreInfo || onRetry) ? (
        <OnboardingCardFooter>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
            {failed && onRetry ? (
              <Button
                type="button"
                variant="ghost"
                size="lg"
                className={cn(onbStepSecondaryBtn, 'rounded-xl')}
                onClick={onRetry}
              >
                Try again
              </Button>
            ) : null}
            {canProceed && onContinue ? (
              <Button
                type="button"
                size="lg"
                onClick={onContinue}
                className={cn(onbStepPrimaryBtn, 'w-full rounded-xl sm:w-auto')}
              >
                Review template
              </Button>
            ) : null}
            {belowThreshold && onAddMoreInfo ? (
              <Button
                type="button"
                variant="ghost"
                size="lg"
                onClick={onAddMoreInfo}
                className={cn(onbStepSecondaryBtn, 'rounded-xl')}
              >
                Add more documents
              </Button>
            ) : null}
          </div>
        </OnboardingCardFooter>
      ) : null}
    </div>
  );
}
