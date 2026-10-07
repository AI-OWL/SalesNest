'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { acknowledgeDnaReview, teamOnboardingStep10Path } from '@/lib/onboardingDnaReview';
import { profileNeedsDnaReview } from '@/lib/auth/dnaReviewPending';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { parseGapReportFromProfile } from '@/lib/onboardingGapReport';
import { fetchCompanyDna, patchCompanyDna } from '@/lib/api/companyDna';
import { useOnboardingShellTheme } from '@/hooks/useOnboardingShellTheme';
import { onbCardShell, onbStepPrimaryBtn, onbStepSecondaryBtn } from '@/app/onboarding/onboardingBlockTheme';
import {
  OnboardingCardFooter,
  OnboardingPageHeader,
} from '@/features/onboarding/onboardingStepChrome';
import { ReviewQuestionRow } from '@/features/onboarding/ReviewQuestionRow';
import {
  DNA_REVIEW_FIELD_DEFS,
  buildDnaPatchFromReviewValues,
  buildOnboardingBlocksPatchFromReviewValues,
  canConfirmDnaReview,
  fieldGapStatus,
  flaggedLabelsFromGapReport,
  groupReviewFieldsByUploadSection,
  initialDnaReviewValues,
  isFieldFlaggedMissing,
  partitionReviewFields,
  sectionAllFieldsFilled,
  sectionOpenGapCount,
  testDnaReviewValues,
  type DnaReviewValues,
} from '@/features/onboarding/teamDnaReviewFields';
import {
  TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX,
  TEAM_DOCUMENT_UPLOAD_SECTIONS,
} from '@/features/onboarding/teamDocumentUploadSections';
import { OnboardingDnaCompactBar } from '@/features/onboarding/OnboardingDnaCompactBar';
import { OnboardingConfirmRow } from '@/features/onboarding/onboardingStepChrome';
import { DNA_REVIEW_COMPLETENESS_THRESHOLD } from '@/features/onboarding/teamDnaReviewFields';
import type { RagGapReport, RagUnreadableFile } from '@/features/onboarding/rag/onboardingRagApi';
import { UnreadableFilesNotice } from '@/features/onboarding/rag/UnreadableFilesNotice';
import { CompanyHealthSignals } from '@/features/onboarding/CompanyHealthSignals';
import { ConflictsSection } from '@/features/onboarding/conflicts/ConflictsSection';
import { resolvedConflictPatch } from '@/features/onboarding/conflicts/conflictResolution';
import type { CompanyInfoConflict } from '@/lib/api/companyInformation';
import { reviewFieldFreshness } from '@/features/onboarding/reviewFieldFreshness';
import { DNA_ENHANCEMENT_FIELD_IDS, resolveDisplayDnaPct } from '@/features/onboarding/buildOnboardingDnaGapHints';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

const shell =
  'fixed inset-0 z-[1] flex flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]';
const contentWrap =
  'mx-auto flex min-h-0 w-full min-w-0 max-w-6xl flex-1 flex-col overflow-hidden px-4 pb-6 pt-[max(3.5rem,env(safe-area-inset-top))] sm:px-6';
const REVIEW_CONTENT_MAX_W = 'max-w-4xl';

function ReviewCallout({
  tone,
  children,
}: {
  tone: 'info' | 'warn';
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border px-4 py-3 text-sn-sm leading-relaxed',
        tone === 'warn'
          ? 'border-amber-500/25 bg-amber-500/[0.04] text-[color:var(--t2)]'
          : 'border-[color:var(--line2)] bg-[color:var(--s2)]/50 text-[color:var(--t2)]',
      )}
    >
      {children}
    </div>
  );
}

export type TeamOnboardingReviewStepProps = {
  /** Gap report from profile or API — drives tab badges and missing-field highlights. */
  gapReport?: RagGapReport | null;
  /** Server DNA % — used for confirm gate baseline. */
  dnaPct?: number;
  /** In-flow step 4 of the `?test=1` UI walkthrough (no route change). */
  embeddedTestMode?: boolean;
  onTestComplete?: () => void;
  onTestBack?: () => void;
  /** Inline onboarding — show legal consent before confirm when DNA >= threshold. */
  requireLegal?: boolean;
  legalAccepted?: boolean;
  onLegalAcceptedChange?: (value: boolean) => void;
  /** Return to upload step to add missing documents. */
  onAddMoreInfo?: () => void;
  /** Inline team onboarding flow — skip dna_review_pending route gate. */
  embeddedInFlow?: boolean;
  /** After confirm, land on admin workspace instead of library create. */
  enterAdminOnComplete?: boolean;
  /** Inline flow: review only — continue to welcome when DNA >= 80%. */
  embeddedReviewOnly?: boolean;
  onContinueToLegal?: (ctx?: { companyName: string; dnaPct: number }) => void | Promise<void>;
  /** Uploaded files that contributed nothing (listed by name, never counted). */
  unreadableFiles?: RagUnreadableFile[];
};

export function TeamOnboardingReviewStep({
  gapReport: gapReportProp,
  unreadableFiles = [],
  dnaPct: dnaPctProp = 0,
  embeddedTestMode = false,
  onTestComplete,
  onTestBack,
  requireLegal = false,
  legalAccepted = false,
  onLegalAcceptedChange,
  onAddMoreInfo,
  embeddedInFlow = false,
  enterAdminOnComplete = false,
  embeddedReviewOnly = false,
  onContinueToLegal,
}: TeamOnboardingReviewStepProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, user, role, initialize, initialized } = useAuthStore();
  const { style: onbThemeStyle, colorSchemeClass } = useOnboardingShellTheme();

  const orgIdParam = searchParams.get('org')?.trim() || '';
  const isTestMode = embeddedTestMode || searchParams.get('test') === '1';
  const onboardingData = profile?.onboarding_data as Record<string, unknown> | undefined;

  const gapReportFromProfile = useMemo(() => parseGapReportFromProfile(onboardingData), [onboardingData]);
  const gapReport = gapReportProp ?? gapReportFromProfile;
  const flaggedLabels = useMemo(() => flaggedLabelsFromGapReport(gapReport), [gapReport]);

  void onTestBack;

  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingDna, setLoadingDna] = useState(true);
  const [values, setValues] = useState<DnaReviewValues>({});
  const baselineRef = useRef<DnaReviewValues>({});
  const [editedIds, setEditedIds] = useState<Set<string>>(() => new Set());
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [liveDnaPct, setLiveDnaPct] = useState<number>(0);
  const [unresolvedConflicts, setUnresolvedConflicts] = useState(0);
  const valuesRef = useRef<DnaReviewValues>({});
  valuesRef.current = values;

  const uploadSections = useMemo(() => groupReviewFieldsByUploadSection(DNA_REVIEW_FIELD_DEFS), []);
  const activeGroup = uploadSections[activeTabIndex] ?? uploadSections[0];
  const activeSection = activeGroup?.section ?? TEAM_DOCUMENT_UPLOAD_SECTIONS[0];
  const ActiveIcon = activeSection.icon;
  const isLastTab = activeTabIndex >= TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX;

  const serverDnaPct = useMemo(
    () =>
      resolveDisplayDnaPct({
        propPct: dnaPctProp,
        livePct: liveDnaPct,
        gapReport,
      }),
    [liveDnaPct, dnaPctProp, gapReport],
  );

  const dnaReady = serverDnaPct >= DNA_REVIEW_COMPLETENESS_THRESHOLD;
  const legalOk = !requireLegal || legalAccepted;
  const conflictsBlocking = !isTestMode && unresolvedConflicts > 0;

  const canConfirm =
    isTestMode ||
    (!conflictsBlocking &&
      (embeddedReviewOnly
        ? serverDnaPct >= DNA_REVIEW_COMPLETENESS_THRESHOLD
        : canConfirmDnaReview(serverDnaPct, values, flaggedLabels) && legalOk));

  const handleConflictCounts = useCallback((counts: { unresolved: number }) => {
    setUnresolvedConflicts(counts.unresolved);
  }, []);

  const applyConflictValue = useCallback(async (conflict: CompanyInfoConflict, value: string) => {
    const resolved = resolvedConflictPatch(DNA_REVIEW_FIELD_DEFS, valuesRef.current, conflict, value);
    if (!resolved) return;
    const { rowId, nextRow, patch } = resolved;
    if (Object.keys(patch).length) {
      const { error } = await patchCompanyDna(patch);
      if (error) throw new Error(`Couldn't save this value (${error}).`);
    }
    setValues((prev) => ({ ...prev, [rowId]: nextRow }));
    baselineRef.current = { ...baselineRef.current, [rowId]: nextRow };
    setEditedIds((prev) => {
      const nextSet = new Set(prev);
      nextSet.delete(rowId);
      return nextSet;
    });
  }, []);

  useEffect(() => {
    if (embeddedTestMode) {
      const initial = testDnaReviewValues();
      baselineRef.current = initial;
      setValues(initial);
      setLoadingDna(false);
      setLoadError(null);
      return;
    }
    if (!initialized) void initialize();
  }, [embeddedTestMode, initialized, initialize]);

  useEffect(() => {
    if (isTestMode || embeddedTestMode || embeddedInFlow || !initialized || !profile) return;
    if (!profileNeedsDnaReview(profile)) {
      router.replace(defaultAppHomeForRole(role));
    }
  }, [isTestMode, embeddedTestMode, embeddedInFlow, initialized, profile, role, router]);

  useEffect(() => {
    if (embeddedTestMode) return;
    if (!initialized) return;
    if (isTestMode) {
      const initial = testDnaReviewValues();
      baselineRef.current = initial;
      setValues(initial);
      setLoadingDna(false);
      setLoadError(null);
      return;
    }
    if (!user || user.is_anonymous) return;
    let cancelled = false;
    setLoadingDna(true);
    setLoadError(null);
    void fetchCompanyDna()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setLoadError(error);
          const initial = initialDnaReviewValues(null, onboardingData);
          baselineRef.current = initial;
          setValues(initial);
          return;
        }
        const initial = initialDnaReviewValues(data ?? null, onboardingData);
        baselineRef.current = initial;
        setValues(initial);
        const overall = data?.health_scores?.overall;
        const resolved = resolveDisplayDnaPct({
          propPct: dnaPctProp,
          livePct: typeof overall === 'number' ? Math.round(overall) : 0,
          gapReport,
        });
        if (resolved > 0) setLiveDnaPct(resolved);
      })
      .finally(() => {
        if (!cancelled) setLoadingDna(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialized, user, onboardingData, isTestMode, embeddedTestMode, dnaPctProp, gapReport]);

  const orgMismatch =
    Boolean(orgIdParam && profile?.organization_id && orgIdParam !== profile.organization_id);

  const handleFieldChange = useCallback((fieldId: string, next: string) => {
    setValues((prev) => ({ ...prev, [fieldId]: next }));
    setEditedIds((prev) => {
      const baseline = baselineRef.current[fieldId] ?? '';
      const nextSet = new Set(prev);
      if (next.trim() !== baseline.trim()) nextSet.add(fieldId);
      else nextSet.delete(fieldId);
      return nextSet;
    });
  }, []);

  const handleNextSection = useCallback(() => {
    if (activeTabIndex < TEAM_DOCUMENT_UPLOAD_LAST_SECTION_INDEX) {
      setActiveTabIndex((i) => i + 1);
    }
  }, [activeTabIndex]);

  const handleConfirm = useCallback(async () => {
    if (confirmBusy || conflictsBlocking || (!isTestMode && !canConfirm && !embeddedReviewOnly)) return;
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      if (isTestMode) {
        if (onTestComplete) onTestComplete();
        else router.push('/');
        return;
      }
      const patch = buildDnaPatchFromReviewValues(values, baselineRef.current);
      const blockPatch = buildOnboardingBlocksPatchFromReviewValues(values, baselineRef.current);
      if (Object.keys(blockPatch).length) {
        patch.onboarding_blocks = blockPatch;
      }
      if (Object.keys(patch).length > 0) {
        const { error } = await patchCompanyDna(patch);
        if (error) throw new Error(error);
        baselineRef.current = { ...values };
        setEditedIds(new Set());
      }
      const { data: refreshed } = await fetchCompanyDna();
      const refreshedPct = Math.round(Number(refreshed?.health_scores?.overall ?? 0));
      const resolved = resolveDisplayDnaPct({
        propPct: Math.max(serverDnaPct, dnaPctProp),
        livePct: refreshedPct,
        gapReport,
      });
      if (resolved > 0) setLiveDnaPct(resolved);

      if (embeddedReviewOnly && onContinueToLegal) {
        const pct = resolveDisplayDnaPct({
          propPct: Math.max(serverDnaPct, dnaPctProp),
          livePct: resolved,
          gapReport,
        });
        if (pct < DNA_REVIEW_COMPLETENESS_THRESHOLD) {
          throw new Error(
            `Company Information is ${pct}% — reach ${DNA_REVIEW_COMPLETENESS_THRESHOLD}% by filling the highlighted fields.`,
          );
        }
        const companyName = (
          values.company_name ||
          refreshed?.company_name ||
          ''
        ).trim();
        await Promise.resolve(
          onContinueToLegal({
            companyName: companyName || 'Your company',
            dnaPct: serverDnaPct,
          }),
        );
        setConfirmBusy(false);
        return;
      }

      const result = await acknowledgeDnaReview({ dnaPct: serverDnaPct });
      router.replace(
        enterAdminOnComplete
          ? defaultAppHomeForRole(role)
          : teamOnboardingStep10Path(result, defaultAppHomeForRole(role)),
      );
    } catch (e) {
      setConfirmError(e instanceof Error ? e.message : 'Could not save your review. Please try again.');
      setConfirmBusy(false);
    }
  }, [
    confirmBusy,
    conflictsBlocking,
    canConfirm,
    values,
    router,
    isTestMode,
    role,
    onTestComplete,
    enterAdminOnComplete,
    embeddedReviewOnly,
    onContinueToLegal,
    serverDnaPct,
    dnaPctProp,
    gapReport,
  ]);

  const bootLoading = embeddedTestMode
    ? false
    : isTestMode
      ? !initialized
      : !initialized || user?.is_anonymous || (loadingDna && !loadError);
  const reviewAllowed =
    isTestMode || embeddedInFlow || Boolean(profile && profileNeedsDnaReview(profile));

  const fieldPartitions = useMemo(
    () =>
      activeGroup
        ? partitionReviewFields(
            activeGroup.fields,
            values,
            flaggedLabels,
            dnaReady,
            DNA_ENHANCEMENT_FIELD_IDS,
          )
        : { populated: [], required: [], optional: [] },
    [activeGroup, values, flaggedLabels, dnaReady],
  );

  const reviewBody = (
    <div className={cn('mx-auto flex w-full flex-col gap-4 py-1 sm:gap-5', REVIEW_CONTENT_MAX_W)}>
      <OnboardingPageHeader
        compact
        title="Review your Company Information"
        description={
          isTestMode
            ? undefined
            : dnaReady
              ? 'Confirm what we extracted from your documents. Edit any answer, then continue.'
              : 'Review populated answers first, then fill highlighted gaps to reach 80%.'
        }
      />

      <OnboardingDnaCompactBar dnaPct={serverDnaPct} />

      {!isTestMode ? (
        <ConflictsSection onApplyValue={applyConflictValue} onCountsChange={handleConflictCounts} />
      ) : null}

      {!isTestMode ? <CompanyHealthSignals health={gapReport?.health} /> : null}

      {!isTestMode && orgMismatch ? (
        <ReviewCallout tone="warn">
          This review link is for a different organization. Sign in with the account that completed setup.
        </ReviewCallout>
      ) : null}

      {!isTestMode && loadError ? (
        <ReviewCallout tone="warn">
          Could not load live DNA ({loadError}). Showing saved onboarding answers — you can still edit and confirm.
        </ReviewCallout>
      ) : null}

      <div
        className={cn(
          onbCardShell,
          'flex max-h-[min(72vh,760px)] flex-col overflow-hidden rounded-2xl border-[color:var(--line)] bg-[color:var(--s1)] shadow-none',
        )}
      >
        <div className="shrink-0 border-b border-[color:var(--line)] px-5 pt-4 sm:px-7">
          <p className="mb-2.5 text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
            Extracted answers
          </p>
          <nav
            className="-mx-1 flex gap-0.5 overflow-x-auto pb-0"
            role="tablist"
            aria-label="Review sections"
          >
            {uploadSections.map((group, index) => {
              const isActive = index === activeTabIndex;
              const openGaps = sectionOpenGapCount(group.fields, values, flaggedLabels);
              const allFilled = sectionAllFieldsFilled(group.fields, values);
              return (
                <button
                  key={group.section.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTabIndex(index)}
                  className={cn(
                    'relative shrink-0 rounded-t-lg px-3 pb-2.5 pt-1.5 text-sn-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[color:var(--s2)] text-[color:var(--t1)]'
                      : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {group.section.shortLabel}
                  {openGaps > 0 && !dnaReady ? (
                    <span className="ml-1.5 inline-flex min-w-[1.125rem] items-center justify-center rounded-full bg-[hsl(var(--destructive)/0.12)] px-1.5 py-0.5 text-sn-xs font-semibold tabular-nums text-[hsl(var(--destructive))]">
                      {openGaps}
                    </span>
                  ) : allFilled ? (
                    <CheckCircle2
                      className="ml-1 inline h-3.5 w-3.5 text-emerald-500"
                      aria-label="Complete"
                    />
                  ) : null}
                  {isActive ? (
                    <span
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-[color:var(--onb-blue)]"
                      aria-hidden
                    />
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6" role="tabpanel">
          <div className="mb-5 flex gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s2)] text-[color:var(--onb-blue)]">
              <ActiveIcon className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">{activeSection.title}</h2>
              <p className="mt-0.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
                {activeSection.description}
              </p>
            </div>
          </div>

          {fieldPartitions.populated.length > 0 ? (
            <div className="space-y-5">
              {fieldPartitions.populated.map((def) => (
                <ReviewQuestionRow
                  key={def.id}
                  def={def}
                  value={values[def.id] ?? ''}
                  status={fieldGapStatus(def, values[def.id] ?? '', flaggedLabels, editedIds)}
                  flaggedMissing={false}
                  freshness={reviewFieldFreshness(def.ragFieldKeys, gapReport?.health)}
                  onChange={(next) => handleFieldChange(def.id, next)}
                />
              ))}
            </div>
          ) : null}

          {fieldPartitions.required.length > 0 ? (
            <div className={cn(fieldPartitions.populated.length > 0 && 'mt-6 border-t border-[color:var(--line)] pt-6')}>
              <p className="mb-4 text-sn-xs font-semibold uppercase tracking-[0.08em] text-[hsl(var(--destructive))]">
                Still needed
              </p>
              <div className="space-y-5">
                {fieldPartitions.required.map((def) => (
                  <ReviewQuestionRow
                    key={def.id}
                    def={def}
                    value={values[def.id] ?? ''}
                    status={fieldGapStatus(def, values[def.id] ?? '', flaggedLabels, editedIds)}
                    flaggedMissing={isFieldFlaggedMissing(def, flaggedLabels)}
                    onChange={(next) => handleFieldChange(def.id, next)}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {dnaReady && fieldPartitions.optional.length > 0 ? (
            <div
              className={cn(
                (fieldPartitions.populated.length > 0 || fieldPartitions.required.length > 0) &&
                  'mt-6 border-t border-[color:var(--line)] pt-6',
              )}
            >
              <p className="mb-1 text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                Optional enhancements
              </p>
              <p className="mb-4 text-sn-xs text-[color:var(--t2)]">
                Add anytime — also available on your Company Information page later.
              </p>
              <div className="space-y-5">
                {fieldPartitions.optional.map((def) => (
                  <ReviewQuestionRow
                    key={def.id}
                    def={def}
                    value={values[def.id] ?? ''}
                    status={fieldGapStatus(def, values[def.id] ?? '', flaggedLabels, editedIds)}
                    flaggedMissing={false}
                    onChange={(next) => handleFieldChange(def.id, next)}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {requireLegal && !embeddedReviewOnly && dnaReady ? (
          <div className="border-t border-[color:var(--line)] px-6 py-5 sm:px-9">
            <OnboardingConfirmRow
              id="onb-review-legal"
              checked={legalAccepted}
              onCheckedChange={(v) => onLegalAcceptedChange?.(v)}
              plain
              title="I consent to SalesNest processing my documents"
              description="Your data stays yours, is not used for model training, and is handled securely. SalesNest uses AI for simulated practice and coaching based on your company materials."
            />
          </div>
        ) : null}

        {!isTestMode && unreadableFiles.length > 0 ? (
          <div className="shrink-0 border-t border-[color:var(--line)] px-5 py-3 sm:px-7">
            <UnreadableFilesNotice files={unreadableFiles} />
          </div>
        ) : null}

        <OnboardingCardFooter className="shrink-0 border-t border-[color:var(--line)] bg-[color:var(--s1)]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sn-xs leading-relaxed text-[color:var(--t3)]">
              {isTestMode
                ? 'End of UI preview.'
                : conflictsBlocking
                  ? `Resolve or defer ${unresolvedConflicts} conflicting ${unresolvedConflicts === 1 ? 'answer' : 'answers'} above to continue.`
                  : embeddedReviewOnly
                  ? isLastTab
                    ? dnaReady
                      ? `Last section · DNA is ${serverDnaPct}%. Continue to welcome.`
                      : `Last section · reach ${DNA_REVIEW_COMPLETENESS_THRESHOLD}% to continue.`
                    : dnaReady
                      ? `DNA is ${serverDnaPct}%. Review each section, then continue.`
                      : `Reach ${DNA_REVIEW_COMPLETENESS_THRESHOLD}% to continue — fill highlighted fields.`
                  : dnaReady && legalOk
                    ? 'Confirm to finish setup and enter your workspace.'
                    : !dnaReady
                      ? `Reach ${DNA_REVIEW_COMPLETENESS_THRESHOLD}% before you can enter.`
                      : 'Accept the legal terms above to continue.'}
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {confirmError ? (
                <p className="w-full text-sn-xs text-[hsl(var(--destructive))] sm:mr-auto sm:w-auto" role="alert">
                  {confirmError}
                </p>
              ) : null}
              {!dnaReady && onAddMoreInfo ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="lg"
                  className={cn(onbStepSecondaryBtn, 'rounded-xl')}
                  onClick={onAddMoreInfo}
                >
                  Add documents
                </Button>
              ) : null}
              {!isLastTab ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="lg"
                  onClick={handleNextSection}
                  className={cn(onbStepSecondaryBtn, 'rounded-xl')}
                >
                  Next section
                  <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                </Button>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="lg"
                disabled={
                  confirmBusy ||
                  conflictsBlocking ||
                  (!isTestMode && orgMismatch) ||
                  (!isTestMode && !embeddedReviewOnly && !canConfirm)
                }
                onClick={() => void handleConfirm()}
                className={cn(
                  onbStepPrimaryBtn,
                  'rounded-xl',
                  isLastTab && 'sm:min-w-[11rem]',
                )}
              >
                {confirmBusy ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
                    Saving…
                  </>
                ) : embeddedReviewOnly ? (
                  <>
                    {dnaReady ? 'Continue' : 'Save & check score'}
                    <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                  </>
                ) : (
                  <>
                    {isTestMode ? 'Finish preview' : dnaReady ? 'Enter workspace' : 'Confirm and continue'}
                    <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
                  </>
                )}
              </Button>
            </div>
          </div>
        </OnboardingCardFooter>
      </div>
    </div>
  );

  if (bootLoading || (!isTestMode && initialized && profile && !reviewAllowed)) {
    if (embeddedTestMode) return null;
    return (
      <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
        <RouteMorphLoading label="Loading review…" variant="embedded" />
      </div>
    );
  }

  if (embeddedTestMode || embeddedInFlow) {
    return <div className="w-full shrink-0">{reviewBody}</div>;
  }

  return (
    <div className={cn(shell, colorSchemeClass)} style={onbThemeStyle}>
      <div className={cn(contentWrap, 'justify-start overflow-y-auto')}>{reviewBody}</div>
    </div>
  );
}
